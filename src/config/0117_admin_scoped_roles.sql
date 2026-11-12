-- Add scoped admin roles for blog, listings, and supply network staff.
ALTER TABLE `users`
  MODIFY COLUMN `role` enum(
    'SUPER_ADMIN',
    'ADMIN',
    'ADMIN_BLOG',
    'ADMIN_LISTINGS',
    'ADMIN_SUPPLY',
    'SELLER',
    'CUSTOMER',
    'VERIFIED_CUSTOMER',
    'SERVICE_PROVIDER'
  ) NOT NULL DEFAULT 'CUSTOMER';
