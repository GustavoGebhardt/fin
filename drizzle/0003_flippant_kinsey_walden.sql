PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_recurring_expenses` (
	`id` text PRIMARY KEY NOT NULL,
	`description` text NOT NULL,
	`category_id` text NOT NULL,
	`account_id` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`amount_kind` text DEFAULT 'exato' NOT NULL,
	`due_day` integer,
	`note` text,
	`starts_at` text,
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `categories`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`account_id`) REFERENCES `accounts`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "recurring_expenses_amount_kind_ck" CHECK("__new_recurring_expenses"."amount_kind" in ('exato', 'estimado')),
	CONSTRAINT "recurring_expenses_due_day_ck" CHECK("__new_recurring_expenses"."due_day" is null or ("__new_recurring_expenses"."due_day" >= 1 and "__new_recurring_expenses"."due_day" <= 31)),
	CONSTRAINT "recurring_expenses_starts_at_ck" CHECK("__new_recurring_expenses"."starts_at" is null or "__new_recurring_expenses"."starts_at" glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]')
);
--> statement-breakpoint
INSERT INTO `__new_recurring_expenses`("id", "description", "category_id", "account_id", "amount_cents", "amount_kind", "due_day", "note", "starts_at", "active", "created_at") SELECT "id", "description", "category_id", "account_id", "amount_cents", 'exato', NULL, NULL, NULL, "active", "created_at" FROM `recurring_expenses`;--> statement-breakpoint
DROP TABLE `recurring_expenses`;--> statement-breakpoint
ALTER TABLE `__new_recurring_expenses` RENAME TO `recurring_expenses`;--> statement-breakpoint
PRAGMA foreign_keys=ON;
