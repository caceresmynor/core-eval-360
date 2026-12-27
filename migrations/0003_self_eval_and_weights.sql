-- METH-01: Configurable perspective weights on projects + SELF self-evaluation support on assignments.
-- Compatible with Cloudflare D1 (uses PRAGMA defer_foreign_keys = ON and snapshots dependent answers
-- so ON DELETE CASCADE on DROP TABLE assignments never loses existing answer rows).

ALTER TABLE `projects` ADD COLUMN `weights_json` text;

PRAGMA defer_foreign_keys = ON;

CREATE TABLE `_backup_answers_0003` AS
SELECT
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
FROM `answers`;

CREATE TABLE `assignments_new` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`project_id` text NOT NULL,
	`evaluator_id` text NOT NULL,
	`evaluatee_id` text NOT NULL,
	`relationship` text DEFAULT 'PEER' NOT NULL,
	`status` text DEFAULT 'PENDING' NOT NULL,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`evaluator_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`evaluatee_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "assignments_self_eval_chk" CHECK(("relationship" = 'SELF' AND "evaluator_id" = "evaluatee_id") OR ("relationship" != 'SELF' AND "evaluator_id" != "evaluatee_id")),
	CONSTRAINT "assignments_relationship_chk" CHECK("relationship" IN ('SELF', 'MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER')),
	CONSTRAINT "assignments_status_chk" CHECK("status" IN ('PENDING', 'COMPLETED'))
);

INSERT INTO `assignments_new` (
	`id`,
	`tenant_id`,
	`project_id`,
	`evaluator_id`,
	`evaluatee_id`,
	`relationship`,
	`status`,
	`completed_at`,
	`created_at`,
	`updated_at`
)
SELECT
	`id`,
	`tenant_id`,
	`project_id`,
	`evaluator_id`,
	`evaluatee_id`,
	`relationship`,
	`status`,
	`completed_at`,
	`created_at`,
	`updated_at`
FROM `assignments`;

DROP TABLE `assignments`;

ALTER TABLE `assignments_new` RENAME TO `assignments`;

CREATE UNIQUE INDEX `assignments_eval_pair_project_uq` ON `assignments` (`evaluator_id`,`evaluatee_id`,`project_id`);
CREATE INDEX `assignments_tenant_project_idx` ON `assignments` (`tenant_id`,`project_id`);
CREATE INDEX `assignments_tenant_evaluator_idx` ON `assignments` (`tenant_id`,`evaluator_id`,`status`);
CREATE INDEX `assignments_tenant_evaluatee_idx` ON `assignments` (`tenant_id`,`evaluatee_id`);

INSERT OR IGNORE INTO `answers` (
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
)
SELECT
	`id`,
	`tenant_id`,
	`assignment_id`,
	`question_id`,
	`rating_value`,
	`text_value`,
	`created_at`,
	`updated_at`
FROM `_backup_answers_0003`;

DROP TABLE `_backup_answers_0003`;
