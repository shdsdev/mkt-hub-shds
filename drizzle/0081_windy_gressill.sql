ALTER TABLE "raffles" ADD COLUMN "send_winner_email" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "raffles" AS raffle
SET "send_winner_email" = NOT EXISTS (
  SELECT 1
  FROM "raffle_prizes" AS prize
  WHERE prize."raffle_id" = raffle."id"
    AND prize."send_winner_email" = false
);--> statement-breakpoint
ALTER TABLE "raffle_prizes" DROP COLUMN "send_winner_email";
