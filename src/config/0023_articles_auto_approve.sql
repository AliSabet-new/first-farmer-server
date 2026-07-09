UPDATE `articles`
SET `approval_status` = 'APPROVED'
WHERE `approval_status` <> 'APPROVED'
  AND `deleted_at` IS NULL;
