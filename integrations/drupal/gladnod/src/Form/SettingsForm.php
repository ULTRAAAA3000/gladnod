<?php

namespace Drupal\gladnod\Form;

use Drupal\Core\Form\ConfigFormBase;
use Drupal\Core\Form\FormStateInterface;

/**
 * Settings form: the site key or snippet from the Gladnod dashboard.
 */
class SettingsForm extends ConfigFormBase {

  /**
   * Hosts a snippet may point at.
   */
  const KNOWN_HOSTS = ['gladnod.cc', 'cdn.gladnod.cc', 'gladnod.mrcru96.workers.dev'];

  /**
   * {@inheritdoc}
   */
  public function getFormId() {
    return 'gladnod_settings';
  }

  /**
   * {@inheritdoc}
   */
  protected function getEditableConfigNames() {
    return ['gladnod.settings'];
  }

  /**
   * Script URL from a site key or a whole snippet, or NULL if it is not one.
   */
  public static function scriptUrl(string $input): ?string {
    $input = trim($input);
    if (preg_match('/^[a-z2-9]{6,16}$/', strtolower($input))) {
      return 'https://gladnod.cc/s/' . strtolower($input) . '.js';
    }
    if (!preg_match('#https://([a-z0-9.-]+)/s/([a-z2-9]{6,16})\.js#i', $input, $m)) {
      return NULL;
    }
    $host = strtolower($m[1]);
    if (!in_array($host, self::KNOWN_HOSTS, TRUE)) {
      return NULL;
    }
    return 'https://' . $host . '/s/' . strtolower($m[2]) . '.js';
  }

  /**
   * {@inheritdoc}
   */
  public function buildForm(array $form, FormStateInterface $form_state) {
    $form['intro'] = [
      '#markup' => '<p>' . $this->t('No account yet? Create one for free at <a href="https://gladnod.cc/signup" target="_blank" rel="noopener">gladnod.cc</a>, add your site and design the banner there.') . '</p>',
    ];
    $form['snippet'] = [
      '#type' => 'textarea',
      '#rows' => 2,
      '#title' => $this->t('Site key or snippet'),
      '#description' => $this->t('Paste the snippet from the Install section of your Gladnod dashboard, or only the site key (the part between /s/ and .js). Leave empty to turn the banner off.'),
      '#default_value' => $this->config('gladnod.settings')->get('script_url'),
      '#placeholder' => '<script src="https://gladnod.cc/s/abcd2345.js"></script>',
    ];
    return parent::buildForm($form, $form_state);
  }

  /**
   * {@inheritdoc}
   */
  public function validateForm(array &$form, FormStateInterface $form_state) {
    $value = trim((string) $form_state->getValue('snippet'));
    if ($value !== '' && self::scriptUrl($value) === NULL) {
      $form_state->setErrorByName('snippet', $this->t('This is not a Gladnod snippet. Copy it from the Install section of your dashboard at gladnod.cc.'));
    }
    parent::validateForm($form, $form_state);
  }

  /**
   * {@inheritdoc}
   */
  public function submitForm(array &$form, FormStateInterface $form_state) {
    $value = trim((string) $form_state->getValue('snippet'));
    $this->config('gladnod.settings')
      ->set('script_url', $value === '' ? '' : self::scriptUrl($value))
      ->save();
    parent::submitForm($form, $form_state);
  }

}
