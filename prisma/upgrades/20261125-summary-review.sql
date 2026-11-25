CREATE TABLE IF NOT EXISTS `summary_review` (
  `announcementId` INTEGER NOT NULL PRIMARY KEY,
  `referenceText` TEXT NOT NULL,
  `versionHash` CHAR(64) NOT NULL,
  `edits` INTEGER NOT NULL,
  `referenceWords` INTEGER NOT NULL,
  CONSTRAINT `summary_review_announcement_fk` FOREIGN KEY (`announcementId`)
    REFERENCES `announcement`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
