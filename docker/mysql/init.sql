-- Dijalankan sekali saat volume MySQL pertama kali dibuat.
-- Database terpisah untuk e2e test.
CREATE DATABASE IF NOT EXISTS cartlyn_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON cartlyn_test.* TO 'cartlyn'@'%';
-- Prisma migrate dev membutuhkan shadow database (CREATE/DROP database sementara).
GRANT CREATE, DROP, ALTER, INDEX, REFERENCES ON *.* TO 'cartlyn'@'%';
FLUSH PRIVILEGES;
