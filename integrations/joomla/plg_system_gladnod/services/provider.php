<?php

/**
 * @package     Gladnod Cookie Consent
 * @copyright   (C) 2026 AKERR-SHY s.r.o.
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

\defined('_JEXEC') or die;

use Gladnod\Plugin\System\Gladnod\Extension\Gladnod;
use Joomla\CMS\Extension\PluginInterface;
use Joomla\CMS\Factory;
use Joomla\CMS\Plugin\PluginHelper;
use Joomla\DI\Container;
use Joomla\DI\ServiceProviderInterface;
use Joomla\Event\DispatcherInterface;

return new class () implements ServiceProviderInterface {
    public function register(Container $container): void
    {
        $container->set(
            PluginInterface::class,
            function (Container $container) {
                $plugin = new Gladnod(
                    $container->get(DispatcherInterface::class),
                    (array) PluginHelper::getPlugin('system', 'gladnod')
                );
                $plugin->setApplication(Factory::getApplication());

                return $plugin;
            }
        );
    }
};
