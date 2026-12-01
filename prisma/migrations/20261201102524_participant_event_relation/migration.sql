-- CreateTable
CREATE TABLE "ParticipantEvent" (
    "participant_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    PRIMARY KEY ("participant_id", "event_id"),
    CONSTRAINT "ParticipantEvent_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "Participant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ParticipantEvent_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "Event" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- Copy existing participant-event relationships
INSERT OR IGNORE INTO "ParticipantEvent" ("participant_id", "event_id") SELECT "participant_id", "event_id" FROM "PersonalAccessLink";

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;

CREATE TABLE "new_PersonalAccessLink" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "participant_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "encrypted_token" TEXT NOT NULL,
    "revoked_at" DATETIME,
    CONSTRAINT "PersonalAccessLink_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "Participant" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

DROP TABLE "PersonalAccessLink";
ALTER TABLE "new_PersonalAccessLink" RENAME TO "PersonalAccessLink";
CREATE UNIQUE INDEX "PersonalAccessLink_participant_id_key" ON "PersonalAccessLink"("participant_id");
CREATE UNIQUE INDEX "PersonalAccessLink_token_hash_key" ON "PersonalAccessLink"("token_hash");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
