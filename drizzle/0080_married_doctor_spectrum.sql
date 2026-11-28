ALTER TABLE "raffle_audit" DROP CONSTRAINT "raffle_audit_prize_id_raffle_prizes_id_fk";
--> statement-breakpoint
ALTER TABLE "raffle_audit" ADD CONSTRAINT "raffle_audit_prize_id_raffle_prizes_id_fk" FOREIGN KEY ("prize_id") REFERENCES "public"."raffle_prizes"("id") ON DELETE set null ON UPDATE no action;