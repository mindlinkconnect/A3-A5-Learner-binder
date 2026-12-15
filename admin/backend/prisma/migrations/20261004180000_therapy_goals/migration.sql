-- Therapy batch 3: goal categories, objectives and AI provenance; AI drafts about one goal (goal insights).

-- AlterTable
ALTER TABLE `therapy_ai_drafts` ADD COLUMN `goal_id` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `therapy_goals` ADD COLUMN `ai_draft_id` VARCHAR(191) NULL,
    ADD COLUMN `category` VARCHAR(50) NULL,
    ADD COLUMN `objectives` JSON NULL;

-- CreateIndex
CREATE INDEX `therapy_ai_drafts_goal_id_kind_idx` ON `therapy_ai_drafts`(`goal_id`, `kind`);

-- AddForeignKey
ALTER TABLE `therapy_ai_drafts` ADD CONSTRAINT `therapy_ai_drafts_goal_id_fkey` FOREIGN KEY (`goal_id`) REFERENCES `therapy_goals`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
