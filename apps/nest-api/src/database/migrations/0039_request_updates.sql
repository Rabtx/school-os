-- Families are told in their thread when a request they made (such as leave) is decided.
ALTER TABLE "messages" DROP CONSTRAINT "messages_kind_check";--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_kind_check" CHECK ("kind" IN ('message', 'absence_alert', 'privacy_notice', 'request_update'));
