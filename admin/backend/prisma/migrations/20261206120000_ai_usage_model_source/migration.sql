-- Token usage per model a run used, and where the call came from (Providers Quota). Older rows keep nulls.
ALTER TABLE `ai_api_usage`
    ADD COLUMN `model` VARCHAR(191) NULL,
    ADD COLUMN `input_tokens` INTEGER NULL,
    ADD COLUMN `output_tokens` INTEGER NULL,
    ADD COLUMN `feature` VARCHAR(20) NULL,
    ADD COLUMN `route` VARCHAR(191) NULL,
    ADD COLUMN `code` VARCHAR(255) NULL;
