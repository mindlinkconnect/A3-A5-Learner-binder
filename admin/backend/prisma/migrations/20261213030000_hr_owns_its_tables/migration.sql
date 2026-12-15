-- Database per app, step 4: HR's tables move to its own database (tracker_hr); its data there is seeded fresh.
-- DropForeignKey
ALTER TABLE `hr_attendance_events` DROP FOREIGN KEY `hr_attendance_events_device_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_attendance_events` DROP FOREIGN KEY `hr_attendance_events_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_contribution_brackets` DROP FOREIGN KEY `hr_contribution_brackets_contribution_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_employee_allowances` DROP FOREIGN KEY `hr_employee_allowances_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_employee_credentials` DROP FOREIGN KEY `hr_employee_credentials_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_employee_dependents` DROP FOREIGN KEY `hr_employee_dependents_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_employee_rates` DROP FOREIGN KEY `hr_employee_rates_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_job_applications` DROP FOREIGN KEY `hr_job_applications_employee_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_job_applications` DROP FOREIGN KEY `hr_job_applications_posting_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_loan_payments` DROP FOREIGN KEY `hr_loan_payments_loan_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_loan_payments` DROP FOREIGN KEY `hr_loan_payments_payroll_item_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_payroll_items` DROP FOREIGN KEY `hr_payroll_items_run_id_fkey`;

-- DropForeignKey
ALTER TABLE `hr_schedules` DROP FOREIGN KEY `hr_schedules_employee_id_fkey`;

-- DropTable
DROP TABLE `hr_attendance_devices`;

-- DropTable
DROP TABLE `hr_attendance_events`;

-- DropTable
DROP TABLE `hr_contribution_brackets`;

-- DropTable
DROP TABLE `hr_contributions`;

-- DropTable
DROP TABLE `hr_cutoffs`;

-- DropTable
DROP TABLE `hr_eap_cases`;

-- DropTable
DROP TABLE `hr_employee_allowances`;

-- DropTable
DROP TABLE `hr_employee_credentials`;

-- DropTable
DROP TABLE `hr_employee_dependents`;

-- DropTable
DROP TABLE `hr_employee_rates`;

-- DropTable
DROP TABLE `hr_employees`;

-- DropTable
DROP TABLE `hr_govt_schedules`;

-- DropTable
DROP TABLE `hr_holidays`;

-- DropTable
DROP TABLE `hr_job_applications`;

-- DropTable
DROP TABLE `hr_job_postings`;

-- DropTable
DROP TABLE `hr_late_rules`;

-- DropTable
DROP TABLE `hr_leave_requests`;

-- DropTable
DROP TABLE `hr_loan_payments`;

-- DropTable
DROP TABLE `hr_loans`;

-- DropTable
DROP TABLE `hr_lookups`;

-- DropTable
DROP TABLE `hr_pay_adjustments`;

-- DropTable
DROP TABLE `hr_payroll_items`;

-- DropTable
DROP TABLE `hr_payroll_remittances`;

-- DropTable
DROP TABLE `hr_payroll_runs`;

-- DropTable
DROP TABLE `hr_payroll_settings`;

-- DropTable
DROP TABLE `hr_schedules`;

-- DropTable
DROP TABLE `hr_service_charges`;

-- DropTable
DROP TABLE `hr_tax_brackets`;

