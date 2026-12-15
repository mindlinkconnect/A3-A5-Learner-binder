-- Database per app, step 3: the Binder's tables move to its own database (tracker_binder); its data there is seeded fresh.
-- DropForeignKey
ALTER TABLE `binder_care_team` DROP FOREIGN KEY `binder_care_team_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_ce_files` DROP FOREIGN KEY `binder_ce_files_progress_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_checkin_plans` DROP FOREIGN KEY `binder_checkin_plans_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_checkins` DROP FOREIGN KEY `binder_checkins_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_class_learners` DROP FOREIGN KEY `binder_class_learners_class_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_class_learners` DROP FOREIGN KEY `binder_class_learners_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_class_staff` DROP FOREIGN KEY `binder_class_staff_class_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_concern_additions` DROP FOREIGN KEY `binder_concern_additions_concern_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_concern_receipts` DROP FOREIGN KEY `binder_concern_receipts_concern_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_concerns` DROP FOREIGN KEY `binder_concerns_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_consents` DROP FOREIGN KEY `binder_consents_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_data_requests` DROP FOREIGN KEY `binder_data_requests_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_dimension_scores` DROP FOREIGN KEY `binder_dimension_scores_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_dimension_scores` DROP FOREIGN KEY `binder_dimension_scores_term_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_evidence` DROP FOREIGN KEY `binder_evidence_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_flags` DROP FOREIGN KEY `binder_flags_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_goals` DROP FOREIGN KEY `binder_goals_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_guardian_invites` DROP FOREIGN KEY `binder_guardian_invites_guardian_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_guardians` DROP FOREIGN KEY `binder_guardians_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_guidance_messages` DROP FOREIGN KEY `binder_guidance_messages_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_home_context` DROP FOREIGN KEY `binder_home_context_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_learners` DROP FOREIGN KEY `binder_learners_company_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_learners` DROP FOREIGN KEY `binder_learners_location_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_mlcat_results` DROP FOREIGN KEY `binder_mlcat_results_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_observations` DROP FOREIGN KEY `binder_observations_class_note_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_observations` DROP FOREIGN KEY `binder_observations_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_peer_feedback` DROP FOREIGN KEY `binder_peer_feedback_from_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_plan_checks` DROP FOREIGN KEY `binder_plan_checks_goal_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_plan_goals` DROP FOREIGN KEY `binder_plan_goals_plan_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_plans` DROP FOREIGN KEY `binder_plans_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_profiles` DROP FOREIGN KEY `binder_profiles_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_record_actions` DROP FOREIGN KEY `binder_record_actions_record_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_records` DROP FOREIGN KEY `binder_records_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_referrals` DROP FOREIGN KEY `binder_referrals_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_review_meetings` DROP FOREIGN KEY `binder_review_meetings_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_screening_members` DROP FOREIGN KEY `binder_screening_members_group_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_shares` DROP FOREIGN KEY `binder_shares_record_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_story_replies` DROP FOREIGN KEY `binder_story_replies_evidence_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_strategies` DROP FOREIGN KEY `binder_strategies_learner_id_fkey`;

-- DropForeignKey
ALTER TABLE `binder_work_cycles` DROP FOREIGN KEY `binder_work_cycles_learner_id_fkey`;

-- DropTable
DROP TABLE `binder_break_glass`;

-- DropTable
DROP TABLE `binder_calendar_feeds`;

-- DropTable
DROP TABLE `binder_care_team`;

-- DropTable
DROP TABLE `binder_ce_files`;

-- DropTable
DROP TABLE `binder_ce_modules`;

-- DropTable
DROP TABLE `binder_ce_progress`;

-- DropTable
DROP TABLE `binder_checkin_plans`;

-- DropTable
DROP TABLE `binder_checkins`;

-- DropTable
DROP TABLE `binder_class_learners`;

-- DropTable
DROP TABLE `binder_class_moves`;

-- DropTable
DROP TABLE `binder_class_notes`;

-- DropTable
DROP TABLE `binder_class_staff`;

-- DropTable
DROP TABLE `binder_classes`;

-- DropTable
DROP TABLE `binder_coaching_notes`;

-- DropTable
DROP TABLE `binder_concern_additions`;

-- DropTable
DROP TABLE `binder_concern_receipts`;

-- DropTable
DROP TABLE `binder_concerns`;

-- DropTable
DROP TABLE `binder_conference_slots`;

-- DropTable
DROP TABLE `binder_consents`;

-- DropTable
DROP TABLE `binder_data_requests`;

-- DropTable
DROP TABLE `binder_devices`;

-- DropTable
DROP TABLE `binder_dimension_scores`;

-- DropTable
DROP TABLE `binder_evidence`;

-- DropTable
DROP TABLE `binder_flags`;

-- DropTable
DROP TABLE `binder_goals`;

-- DropTable
DROP TABLE `binder_guardian_invites`;

-- DropTable
DROP TABLE `binder_guardians`;

-- DropTable
DROP TABLE `binder_guidance_messages`;

-- DropTable
DROP TABLE `binder_home_context`;

-- DropTable
DROP TABLE `binder_kid_sessions`;

-- DropTable
DROP TABLE `binder_learners`;

-- DropTable
DROP TABLE `binder_lessons`;

-- DropTable
DROP TABLE `binder_mlcat_clients`;

-- DropTable
DROP TABLE `binder_mlcat_results`;

-- DropTable
DROP TABLE `binder_observations`;

-- DropTable
DROP TABLE `binder_peer_feedback`;

-- DropTable
DROP TABLE `binder_plan_checks`;

-- DropTable
DROP TABLE `binder_plan_goals`;

-- DropTable
DROP TABLE `binder_plans`;

-- DropTable
DROP TABLE `binder_problem_reports`;

-- DropTable
DROP TABLE `binder_profiles`;

-- DropTable
DROP TABLE `binder_record_actions`;

-- DropTable
DROP TABLE `binder_records`;

-- DropTable
DROP TABLE `binder_referrals`;

-- DropTable
DROP TABLE `binder_reports`;

-- DropTable
DROP TABLE `binder_review_meetings`;

-- DropTable
DROP TABLE `binder_rule_sets`;

-- DropTable
DROP TABLE `binder_screening_groups`;

-- DropTable
DROP TABLE `binder_screening_members`;

-- DropTable
DROP TABLE `binder_shares`;

-- DropTable
DROP TABLE `binder_showcase_picks`;

-- DropTable
DROP TABLE `binder_staff_assignments`;

-- DropTable
DROP TABLE `binder_staff_invites`;

-- DropTable
DROP TABLE `binder_staff_roles`;

-- DropTable
DROP TABLE `binder_standards`;

-- DropTable
DROP TABLE `binder_story_replies`;

-- DropTable
DROP TABLE `binder_strategies`;

-- DropTable
DROP TABLE `binder_terms`;

-- DropTable
DROP TABLE `binder_units`;

-- DropTable
DROP TABLE `binder_user_prefs`;

-- DropTable
DROP TABLE `binder_work_cycles`;

