<?php
/**
 * Gladnod Cookie Consent for PrestaShop.
 *
 * @author    AKERR-SHY s.r.o.
 * @copyright 2026 AKERR-SHY s.r.o.
 * @license   https://www.gnu.org/licenses/gpl-2.0.html GNU General Public License version 2 or later
 */

if (!defined('_PS_VERSION_')) {
    exit;
}

class GladnodConsent extends Module
{
    /** Hosts a snippet may point at. */
    const KNOWN_HOSTS = ['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev'];

    const DEFAULT_SERVER = 'https://gladnod.cc';

    const CONFIG_KEY = 'GLADNOD_SITE_KEY';

    public function __construct()
    {
        $this->name = 'gladnodconsent';
        $this->tab = 'front_office_features';
        $this->version = '0.1.0';
        $this->author = 'AKERR-SHY s.r.o.';
        $this->need_instance = 0;
        $this->ps_versions_compliancy = ['min' => '1.7.6.0', 'max' => _PS_VERSION_];
        $this->bootstrap = true;

        parent::__construct();

        $this->displayName = $this->trans('Gladnod Cookie Consent', [], 'Modules.Gladnodconsent.Admin');
        $this->description = $this->trans('Adds the Gladnod cookie banner with Google Consent Mode v2 to your shop.', [], 'Modules.Gladnodconsent.Admin');
    }

    public function install()
    {
        return parent::install() && $this->registerHook('actionOutputHTMLBefore');
    }

    public function uninstall()
    {
        return Configuration::deleteByName(self::CONFIG_KEY) && parent::uninstall();
    }

    /**
     * Script URL from what the shop owner pasted: a site key or the whole snippet.
     * Returns null when it is empty or not a Gladnod address.
     */
    public static function scriptUrl($input)
    {
        $input = trim((string) $input);

        if (preg_match('/^[a-z2-9]{6,16}$/', strtolower($input))) {
            return self::DEFAULT_SERVER . '/s/' . strtolower($input) . '.js';
        }

        if (!preg_match('#https://([a-z0-9.-]+)/s/([a-z2-9]{6,16})\.js#i', $input, $m)) {
            return null;
        }

        $host = strtolower($m[1]);

        if (!in_array($host, self::KNOWN_HOSTS, true)) {
            return null;
        }

        return 'https://' . $host . '/s/' . strtolower($m[2]) . '.js';
    }

    /**
     * Puts the script tag right after <head>, so the banner sets Consent Mode defaults before other tags run.
     * Returns the page unchanged when the URL is missing, already in the page, or there is no <head>.
     */
    public static function inject($html, $url)
    {
        if ($url === null || $html === '' || strpos($html, $url) !== false) {
            return $html;
        }

        $tag = '<script src="' . htmlspecialchars($url, ENT_QUOTES, 'UTF-8') . '" data-cfasync="false" data-gn-via="prestashop"></script>';
        $out = preg_replace('/<head(\s[^>]*)?>/i', '$0' . str_replace('$', '\$', $tag), $html, 1, $count);

        return $count === 1 && $out !== null ? $out : $html;
    }

    /** Called for every front office page just before it is sent. */
    public function hookActionOutputHTMLBefore(array $params)
    {
        if (!isset($params['html']) || !is_string($params['html'])) {
            return;
        }

        $url = self::scriptUrl(Configuration::get(self::CONFIG_KEY));
        $params['html'] = self::inject($params['html'], $url);
    }

    public function getContent()
    {
        $out = '';

        if (Tools::isSubmit('submitGladnodConsent')) {
            $value = trim((string) Tools::getValue(self::CONFIG_KEY));

            if ($value !== '' && self::scriptUrl($value) === null) {
                $out .= $this->displayError($this->trans('That is not a Gladnod site key or snippet. Copy it from your site page on gladnod.cc.', [], 'Modules.Gladnodconsent.Admin'));
            } else {
                Configuration::updateValue(self::CONFIG_KEY, $value);
                $out .= $this->displayConfirmation($this->trans('Saved.', [], 'Modules.Gladnodconsent.Admin'));
            }
        }

        return $out . $this->renderForm();
    }

    protected function renderForm()
    {
        $helper = new HelperForm();
        $helper->module = $this;
        $helper->table = $this->table;
        $helper->default_form_language = (int) Configuration::get('PS_LANG_DEFAULT');
        $helper->identifier = $this->identifier;
        $helper->submit_action = 'submitGladnodConsent';
        $helper->currentIndex = $this->context->link->getAdminLink('AdminModules', false) . '&configure=' . $this->name . '&tab_module=' . $this->tab . '&module_name=' . $this->name;
        $helper->token = Tools::getAdminTokenLite('AdminModules');
        $helper->fields_value = [self::CONFIG_KEY => Configuration::get(self::CONFIG_KEY)];

        return $helper->generateForm([[
            'form' => [
                'legend' => ['title' => $this->trans('Gladnod Cookie Consent', [], 'Modules.Gladnodconsent.Admin'), 'icon' => 'icon-cogs'],
                'description' => $this->trans('Create a free account at gladnod.cc, add your shop, and paste the site key or the whole script tag here. Leave it empty to turn the banner off.', [], 'Modules.Gladnodconsent.Admin'),
                'input' => [[
                    'type' => 'text',
                    'label' => $this->trans('Site key or snippet', [], 'Modules.Gladnodconsent.Admin'),
                    'name' => self::CONFIG_KEY,
                    'col' => 6,
                ]],
                'submit' => ['title' => $this->trans('Save', [], 'Modules.Gladnodconsent.Admin')],
            ],
        ]]);
    }
}
