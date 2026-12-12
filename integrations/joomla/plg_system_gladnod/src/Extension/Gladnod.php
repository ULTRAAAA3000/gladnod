<?php

/**
 * @package     Gladnod Cookie Consent
 * @copyright   (C) 2026 AKERR-SHY s.r.o.
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

namespace Gladnod\Plugin\System\Gladnod\Extension;

\defined('_JEXEC') or die;

use Joomla\CMS\Plugin\CMSPlugin;
use Joomla\Event\SubscriberInterface;

/**
 * Prints the Gladnod cookie banner script as the first element of <head> on the front end.
 * The banner then sets Google Consent Mode v2 defaults before any other tag runs.
 */
final class Gladnod extends CMSPlugin implements SubscriberInterface
{
    /** Hosts a snippet may point at. */
    private const KNOWN_HOSTS = ['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev'];

    private const DEFAULT_SERVER = 'https://gladnod.cc';

    public static function getSubscribedEvents(): array
    {
        return ['onAfterRender' => 'onAfterRender'];
    }

    /**
     * Script URL from what the site owner pasted: a site key or the whole snippet.
     * Returns null when it is empty or not a Gladnod address.
     */
    public static function scriptUrl(string $input): ?string
    {
        $input = trim($input);

        if (preg_match('/^[a-z2-9]{6,16}$/', strtolower($input))) {
            return self::DEFAULT_SERVER . '/s/' . strtolower($input) . '.js';
        }

        if (!preg_match('#https://([a-z0-9.-]+)/s/([a-z2-9]{6,16})\.js#i', $input, $m)) {
            return null;
        }

        $host = strtolower($m[1]);

        if (!\in_array($host, self::KNOWN_HOSTS, true)) {
            return null;
        }

        return 'https://' . $host . '/s/' . strtolower($m[2]) . '.js';
    }

    public function onAfterRender(): void
    {
        $app = $this->getApplication();

        if (!$app->isClient('site') || $app->getDocument() === null || $app->getDocument()->getType() !== 'html') {
            return;
        }

        $url = self::scriptUrl((string) $this->params->get('snippet', ''));

        if ($url === null) {
            return;
        }

        $body = $app->getBody();

        if ($body === '' || strpos($body, $url) !== false) {
            return;
        }

        $tag  = '<script src="' . htmlspecialchars($url, ENT_QUOTES, 'UTF-8') . '" data-cfasync="false" data-gn-via="joomla"></script>';
        $body = preg_replace('/<head(\s[^>]*)?>/i', '$0' . $tag, $body, 1, $count);

        if ($count === 1) {
            $app->setBody($body);
        }
    }
}
