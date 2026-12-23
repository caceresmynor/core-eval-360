CREATE TABLE `answers` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`assignment_id` text NOT NULL,
	`question_id` text NOT NULL,
	`rating_value` integer,
	`text_value` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`assignment_id`) REFERENCES `assignments`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`question_id`) REFERENCES `questions`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "answers_rating_range_chk" CHECK("answers"."rating_value" IS NULL OR ("answers"."rating_value" >= 1 AND "answers"."rating_value" <= 7))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `answers_assignment_question_uq` ON `answers` (`assignment_id`,`question_id`);--> statement-breakpoint
CREATE INDEX `answers_tenant_assignment_idx` ON `answers` (`tenant_id`,`assignment_id`);--> statement-breakpoint
CREATE INDEX `answers_tenant_question_idx` ON `answers` (`tenant_id`,`question_id`);--> statement-breakpoint
CREATE TABLE `assignments` (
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
	CONSTRAINT "assignments_no_self_eval_chk" CHECK("assignments"."evaluator_id" != "assignments"."evaluatee_id"),
	CONSTRAINT "assignments_relationship_chk" CHECK("assignments"."relationship" IN ('MANAGER', 'PEER', 'DIRECT_REPORT', 'OTHER')),
	CONSTRAINT "assignments_status_chk" CHECK("assignments"."status" IN ('PENDING', 'COMPLETED'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `assignments_eval_pair_project_uq` ON `assignments` (`evaluator_id`,`evaluatee_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `assignments_tenant_project_idx` ON `assignments` (`tenant_id`,`project_id`);--> statement-breakpoint
CREATE INDEX `assignments_tenant_evaluator_idx` ON `assignments` (`tenant_id`,`evaluator_id`,`status`);--> statement-breakpoint
CREATE INDEX `assignments_tenant_evaluatee_idx` ON `assignments` (`tenant_id`,`evaluatee_id`);--> statement-breakpoint
CREATE TABLE `audit_logs` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text,
	`actor_user_id` text,
	`action` text NOT NULL,
	`resource_type` text NOT NULL,
	`resource_id` text,
	`metadata_json` text,
	`request_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `audit_logs_tenant_created_idx` ON `audit_logs` (`tenant_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `audit_logs_tenant_action_idx` ON `audit_logs` (`tenant_id`,`action`);--> statement-breakpoint
CREATE INDEX `audit_logs_request_id_idx` ON `audit_logs` (`request_id`);--> statement-breakpoint
CREATE TABLE `competencies` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`display_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competencies_tenant_name_uq` ON `competencies` (`tenant_id`,`name`);--> statement-breakpoint
CREATE INDEX `competencies_tenant_order_idx` ON `competencies` (`tenant_id`,`display_order`);--> statement-breakpoint
CREATE TABLE `magic_link_tokens` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`used_at` integer,
	`created_ip_hash` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `magic_link_tokens_hash_uq` ON `magic_link_tokens` (`token_hash`);--> statement-breakpoint
CREATE INDEX `magic_link_tokens_tenant_user_idx` ON `magic_link_tokens` (`tenant_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `magic_link_tokens_tenant_expires_idx` ON `magic_link_tokens` (`tenant_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`starts_at` integer,
	`ends_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "projects_status_chk" CHECK("projects"."status" IN ('DRAFT', 'ACTIVE', 'CLOSED'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `projects_tenant_name_uq` ON `projects` (`tenant_id`,`name`);--> statement-breakpoint
CREATE INDEX `projects_tenant_status_idx` ON `projects` (`tenant_id`,`status`);--> statement-breakpoint
CREATE TABLE `questions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`competency_id` text NOT NULL,
	`prompt` text NOT NULL,
	`type` text NOT NULL,
	`scale_min` integer DEFAULT 1 NOT NULL,
	`scale_max` integer DEFAULT 7 NOT NULL,
	`is_required` integer DEFAULT 1 NOT NULL,
	`display_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`competency_id`) REFERENCES `competencies`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "questions_type_chk" CHECK("questions"."type" IN ('RATING', 'OPEN')),
	CONSTRAINT "questions_scale_chk" CHECK("questions"."scale_min" >= 1 AND "questions"."scale_max" >= "questions"."scale_min"),
	CONSTRAINT "questions_is_required_chk" CHECK("questions"."is_required" IN (0, 1))
);
--> statement-breakpoint
CREATE INDEX `questions_tenant_competency_idx` ON `questions` (`tenant_id`,`competency_id`,`display_order`);--> statement-breakpoint
CREATE UNIQUE INDEX `questions_tenant_comp_prompt_uq` ON `questions` (`tenant_id`,`competency_id`,`prompt`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`user_agent` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessions_hash_uq` ON `sessions` (`token_hash`);--> statement-breakpoint
CREATE INDEX `sessions_tenant_user_idx` ON `sessions` (`tenant_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `sessions_tenant_expires_idx` ON `sessions` (`tenant_id`,`expires_at`);--> statement-breakpoint
CREATE TABLE `tenants` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`branding_json` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_slug_uq` ON `tenants` (`slug`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`email` text NOT NULL,
	`name` text NOT NULL,
	`role` text NOT NULL,
	`password_hash` text,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "users_role_chk" CHECK("users"."role" IN ('ADMIN', 'MANAGER', 'EMPLOYEE')),
	CONSTRAINT "users_is_active_chk" CHECK("users"."is_active" IN (0, 1)),
	CONSTRAINT "users_email_lower_chk" CHECK("users"."email" = lower("users"."email"))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `users_email_uq` ON `users` (`email`);--> statement-breakpoint
CREATE INDEX `users_tenant_id_idx` ON `users` (`tenant_id`);--> statement-breakpoint
CREATE INDEX `users_tenant_email_idx` ON `users` (`tenant_id`,`email`);--> statement-breakpoint
CREATE INDEX `users_tenant_role_idx` ON `users` (`tenant_id`,`role`);