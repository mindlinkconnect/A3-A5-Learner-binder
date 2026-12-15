-- Email accounts: any number per provider (several Gmail or SMTP logins), so (kind, provider) is no longer unique.
DROP INDEX `integration_providers_kind_provider_key` ON `integration_providers`;
