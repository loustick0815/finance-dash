ALTER TABLE `categories` ADD `kind` text DEFAULT 'EXPENSE' NOT NULL;--> statement-breakpoint
ALTER TABLE `categories` ADD `is_fixed` integer DEFAULT false NOT NULL;