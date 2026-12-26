-- MySQL dump 10.13  Distrib 8.4.8, for Linux (x86_64)
--
-- Host: localhost    Database: customer_dev
-- ------------------------------------------------------
-- Server version	8.4.8

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `flyway_schema_history`
--

DROP TABLE IF EXISTS `flyway_schema_history`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `flyway_schema_history` (
  `installed_rank` int NOT NULL,
  `version` varchar(50) DEFAULT NULL,
  `description` varchar(200) NOT NULL,
  `type` varchar(20) NOT NULL,
  `script` varchar(1000) NOT NULL,
  `checksum` int DEFAULT NULL,
  `installed_by` varchar(100) NOT NULL,
  `installed_on` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `execution_time` int NOT NULL,
  `success` tinyint(1) NOT NULL,
  PRIMARY KEY (`installed_rank`),
  KEY `flyway_schema_history_s_idx` (`success`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `flyway_schema_history`
--

LOCK TABLES `flyway_schema_history` WRITE;
/*!40000 ALTER TABLE `flyway_schema_history` DISABLE KEYS */;
INSERT INTO `flyway_schema_history` VALUES (1,'1','create customer identity','SQL','V1__create_customer_identity.sql',-1882252244,'customer','2026-12-12 09:26:01',89,1),(2,'2','create shipments','SQL','V2__create_shipments.sql',-114809960,'customer','2026-12-12 09:26:01',78,1),(3,'3','create payments and refunds','SQL','V3__create_payments_and_refunds.sql',1655995033,'customer','2026-12-12 09:26:01',77,1),(4,'4','add shipping payer and cod','SQL','V4__add_shipping_payer_and_cod.sql',1770115147,'customer','2026-12-12 09:26:01',97,1),(5,'5','add shipment location fields','SQL','V5__add_shipment_location_fields.sql',-1203252061,'customer','2026-12-12 09:26:01',88,1);
/*!40000 ALTER TABLE `flyway_schema_history` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `payments`
--

DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `payment_id` bigint NOT NULL AUTO_INCREMENT,
  `shipment_id` bigint NOT NULL,
  `amount` decimal(15,2) NOT NULL,
  `payment_method` varchar(20) NOT NULL,
  `payment_status` varchar(30) NOT NULL,
  `transaction_ref` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_transaction_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `response_code` varchar(10) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `paid_at` datetime(6) DEFAULT NULL,
  `merchant_code` varchar(8) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_created_date` char(14) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `provider_transaction_status` varchar(2) DEFAULT NULL,
  `expires_at` datetime(6) DEFAULT NULL,
  `next_check_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`payment_id`),
  UNIQUE KEY `uq_payments_transaction_ref` (`transaction_ref`),
  KEY `ix_payments_shipment_status` (`shipment_id`,`payment_status`),
  KEY `ix_payments_reconciliation` (`payment_status`,`next_check_at`),
  CONSTRAINT `fk_payments_shipment` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`shipment_id`),
  CONSTRAINT `ck_payments_amount` CHECK (((`amount` >= 0) and (`amount` = floor(`amount`)))),
  CONSTRAINT `ck_payments_method` CHECK ((`payment_method` in (_utf8mb4'CASH',_utf8mb4'VNPAY'))),
  CONSTRAINT `ck_payments_status` CHECK ((`payment_status` in (_utf8mb4'PENDING',_utf8mb4'UNKNOWN',_utf8mb4'PAID',_utf8mb4'FAILED',_utf8mb4'EXPIRED'))),
  CONSTRAINT `ck_payments_vnpay_metadata` CHECK (((`payment_method` <> _utf8mb4'VNPAY') or ((`transaction_ref` is not null) and (length(`transaction_ref`) > 0) and (`merchant_code` is not null) and (length(`merchant_code`) = 8) and (`provider_created_date` is not null) and regexp_like(`provider_created_date`,_utf8mb4'^[0-9]{14}$'))))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `payments`
--

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `refunds`
--

DROP TABLE IF EXISTS `refunds`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `refunds` (
  `refund_id` bigint NOT NULL AUTO_INCREMENT,
  `payment_id` bigint NOT NULL,
  `refund_amount` decimal(15,2) NOT NULL,
  `refund_status` varchar(30) NOT NULL,
  `request_id` varchar(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `provider_transaction_id` varchar(100) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `response_code` varchar(10) DEFAULT NULL,
  `failure_reason` varchar(500) DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `refunded_at` datetime(6) DEFAULT NULL,
  `provider_transaction_status` varchar(2) DEFAULT NULL,
  `next_check_at` datetime(6) DEFAULT NULL,
  `request_metadata` json DEFAULT NULL,
  PRIMARY KEY (`refund_id`),
  UNIQUE KEY `uq_refunds_payment` (`payment_id`),
  UNIQUE KEY `uq_refunds_request` (`request_id`),
  KEY `ix_refunds_reconciliation` (`refund_status`,`next_check_at`),
  CONSTRAINT `fk_refunds_payment` FOREIGN KEY (`payment_id`) REFERENCES `payments` (`payment_id`),
  CONSTRAINT `ck_refunds_amount` CHECK (((`refund_amount` >= 0) and (`refund_amount` = floor(`refund_amount`)))),
  CONSTRAINT `ck_refunds_request` CHECK (regexp_like(`request_id`,_utf8mb4'^[A-Za-z0-9]{1,32}$')),
  CONSTRAINT `ck_refunds_status` CHECK ((`refund_status` in (_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'SUCCESS',_utf8mb4'FAILED')))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `refunds`
--

LOCK TABLES `refunds` WRITE;
/*!40000 ALTER TABLE `refunds` DISABLE KEYS */;
/*!40000 ALTER TABLE `refunds` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `roles`
--

DROP TABLE IF EXISTS `roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `roles` (
  `role_id` int NOT NULL AUTO_INCREMENT,
  `role_name` varchar(50) NOT NULL,
  PRIMARY KEY (`role_id`),
  UNIQUE KEY `uq_roles_name` (`role_name`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `roles`
--

LOCK TABLES `roles` WRITE;
/*!40000 ALTER TABLE `roles` DISABLE KEYS */;
INSERT INTO `roles` VALUES (1,'CUSTOMER');
/*!40000 ALTER TABLE `roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shipment_items`
--

DROP TABLE IF EXISTS `shipment_items`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shipment_items` (
  `shipment_item_id` bigint NOT NULL AUTO_INCREMENT,
  `shipment_id` bigint NOT NULL,
  `item_name` varchar(255) NOT NULL,
  `item_category` varchar(100) NOT NULL,
  `quantity` int NOT NULL,
  `declared_value` decimal(15,2) NOT NULL,
  `note` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`shipment_item_id`),
  KEY `fk_shipment_items_shipment` (`shipment_id`),
  CONSTRAINT `fk_shipment_items_shipment` FOREIGN KEY (`shipment_id`) REFERENCES `shipments` (`shipment_id`),
  CONSTRAINT `ck_shipment_items_quantity` CHECK ((`quantity` > 0)),
  CONSTRAINT `ck_shipment_items_value` CHECK ((`declared_value` >= 0))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shipment_items`
--

LOCK TABLES `shipment_items` WRITE;
/*!40000 ALTER TABLE `shipment_items` DISABLE KEYS */;
INSERT INTO `shipment_items` VALUES (1,1,'Sách','Ấn phẩm',1,0.00,NULL),(2,2,'1','1',1,0.00,NULL),(3,3,'1','1',1,0.00,NULL),(4,4,'2','2',1,0.00,NULL),(5,5,'3','3',30,3000000.00,NULL),(6,5,'4','4',1,3000.00,NULL);
/*!40000 ALTER TABLE `shipment_items` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `shipments`
--

DROP TABLE IF EXISTS `shipments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `shipments` (
  `shipment_id` bigint NOT NULL AUTO_INCREMENT,
  `customer_id` bigint DEFAULT NULL,
  `tracking_code` varchar(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `sender_name` varchar(255) NOT NULL,
  `sender_phone` varchar(20) NOT NULL,
  `sender_address` varchar(500) NOT NULL,
  `sender_lat` decimal(10,7) DEFAULT NULL,
  `sender_lng` decimal(10,7) DEFAULT NULL,
  `sender_address_note` varchar(500) DEFAULT NULL,
  `recipient_name` varchar(255) NOT NULL,
  `recipient_phone` varchar(20) NOT NULL,
  `recipient_address` varchar(500) NOT NULL,
  `recipient_lat` decimal(10,7) DEFAULT NULL,
  `recipient_lng` decimal(10,7) DEFAULT NULL,
  `recipient_address_note` varchar(500) DEFAULT NULL,
  `weight` decimal(10,3) NOT NULL,
  `length` decimal(10,2) NOT NULL,
  `width` decimal(10,2) NOT NULL,
  `height` decimal(10,2) NOT NULL,
  `shipping_fee` decimal(15,2) NOT NULL,
  `pickup_method` varchar(20) NOT NULL,
  `creation_channel` varchar(20) NOT NULL,
  `drop_off_warehouse_id` int DEFAULT NULL,
  `created_by` int NOT NULL,
  `note` text,
  `cancel_reason` varchar(500) DEFAULT NULL,
  `cancelled_at` datetime(6) DEFAULT NULL,
  `cancelled_by` int DEFAULT NULL,
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `payment_method` varchar(20) NOT NULL,
  `shipping_payer` varchar(20) NOT NULL DEFAULT 'SENDER',
  `cod_amount` decimal(15,2) NOT NULL DEFAULT '0.00',
  `creation_request_scope` varchar(160) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `creation_request_key` varchar(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `creation_request_hash` char(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `created_by_source` varchar(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  `sync_status` varchar(30) NOT NULL DEFAULT 'PENDING',
  `sync_attempt_count` int NOT NULL DEFAULT '0',
  `sync_next_attempt_at` datetime(6) DEFAULT NULL,
  `sync_started_at` datetime(6) DEFAULT NULL,
  `sync_last_error_code` varchar(64) DEFAULT NULL,
  `cancellation_status` varchar(30) NOT NULL DEFAULT 'NONE',
  `cancellation_source` varchar(20) DEFAULT NULL,
  `cancellation_request_key` varchar(128) CHARACTER SET ascii COLLATE ascii_bin DEFAULT NULL,
  `cancellation_next_check_at` datetime(6) DEFAULT NULL,
  PRIMARY KEY (`shipment_id`),
  UNIQUE KEY `uq_shipments_tracking` (`tracking_code`),
  UNIQUE KEY `uq_shipments_creation_request` (`creation_request_scope`,`creation_request_key`),
  KEY `ix_shipments_customer_created` (`customer_id`,`created_at`,`shipment_id`),
  KEY `ix_shipments_sync_schedule` (`sync_status`,`sync_next_attempt_at`),
  KEY `ix_shipments_cancel_schedule` (`cancellation_status`,`cancellation_next_check_at`),
  CONSTRAINT `fk_shipments_customer` FOREIGN KEY (`customer_id`) REFERENCES `users` (`user_id`),
  CONSTRAINT `ck_shipments_actor` CHECK (((`created_by` > 0) and ((`cancelled_by` is null) or (`cancelled_by` > 0)))),
  CONSTRAINT `ck_shipments_attempts` CHECK ((`sync_attempt_count` >= 0)),
  CONSTRAINT `ck_shipments_cancel_source` CHECK (((`cancellation_source` is null) or (`cancellation_source` in (_utf8mb4'LOCAL',_utf8mb4'EXTERNAL')))),
  CONSTRAINT `ck_shipments_cancellation` CHECK ((`cancellation_status` in (_utf8mb4'NONE',_utf8mb4'REQUESTED',_utf8mb4'UNKNOWN',_utf8mb4'CONFIRMED',_utf8mb4'REJECTED'))),
  CONSTRAINT `ck_shipments_channel` CHECK ((`creation_channel` in (_utf8mb4'ONLINE',_utf8mb4'COUNTER'))),
  CONSTRAINT `ck_shipments_cod` CHECK (((`cod_amount` >= 0) and (`cod_amount` = floor(`cod_amount`)))),
  CONSTRAINT `ck_shipments_counter` CHECK (((`creation_channel` <> _utf8mb4'COUNTER') or (`pickup_method` = _utf8mb4'DROP_OFF'))),
  CONSTRAINT `ck_shipments_customer` CHECK (((`creation_channel` <> _utf8mb4'ONLINE') or (`customer_id` is not null))),
  CONSTRAINT `ck_shipments_fee` CHECK (((`shipping_fee` >= 0) and (`shipping_fee` = floor(`shipping_fee`)))),
  CONSTRAINT `ck_shipments_location` CHECK ((((`pickup_method` = _utf8mb4'DROP_OFF') and (`drop_off_warehouse_id` is not null) and (`drop_off_warehouse_id` > 0)) or ((`pickup_method` = _utf8mb4'HOME_PICKUP') and (`drop_off_warehouse_id` is null)))),
  CONSTRAINT `ck_shipments_parcel` CHECK (((`weight` > 0) and (`length` > 0) and (`width` > 0) and (`height` > 0))),
  CONSTRAINT `ck_shipments_payer` CHECK ((`shipping_payer` in (_utf8mb4'SENDER',_utf8mb4'RECIPIENT'))),
  CONSTRAINT `ck_shipments_payment` CHECK ((`payment_method` in (_utf8mb4'CASH',_utf8mb4'VNPAY'))),
  CONSTRAINT `ck_shipments_pickup` CHECK ((`pickup_method` in (_utf8mb4'HOME_PICKUP',_utf8mb4'DROP_OFF'))),
  CONSTRAINT `ck_shipments_recipient_cash` CHECK (((`shipping_payer` <> _utf8mb4'RECIPIENT') or (`payment_method` = _utf8mb4'CASH'))),
  CONSTRAINT `ck_shipments_recipient_coords` CHECK ((((`recipient_lat` is null) and (`recipient_lng` is null)) or ((`recipient_lat` is not null) and (`recipient_lng` is not null) and (`recipient_lat` between -(90) and 90) and (`recipient_lng` between -(180) and 180)))),
  CONSTRAINT `ck_shipments_sender_coords` CHECK ((((`sender_lat` is null) and (`sender_lng` is null)) or ((`sender_lat` is not null) and (`sender_lng` is not null) and (`sender_lat` between -(90) and 90) and (`sender_lng` between -(180) and 180)))),
  CONSTRAINT `ck_shipments_sync` CHECK ((`sync_status` in (_utf8mb4'WAITING_PAYMENT',_utf8mb4'PENDING',_utf8mb4'PROCESSING',_utf8mb4'SYNCED',_utf8mb4'UNKNOWN',_utf8mb4'BLOCKED',_utf8mb4'CANCELLED')))
) ENGINE=InnoDB AUTO_INCREMENT=6 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `shipments`
--

LOCK TABLES `shipments` WRITE;
/*!40000 ALTER TABLE `shipments` DISABLE KEYS */;
INSERT INTO `shipments` VALUES (1,5,'DC02262521D7C3B692306A82F60863C05F','Đăng Đỗ Ngọc','0123456789','Hồ Gươm Plaza, Đường Trần Phú, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam',20.9792067,105.7856361,NULL,'dang 21','01234567890','Hồ Tây, Hà Nội, 11214, Việt Nam',21.0580419,105.8139655,NULL,1.000,1.00,1.00,1.00,20000.00,'HOME_PICKUP','ONLINE',NULL,5,NULL,NULL,NULL,NULL,'2026-12-12 10:10:40.297171','CASH','SENDER',0.00,'customer:5','361bf484-21a0-44e6-a8d9-d8eba51729cf','09bf6e11d03644d5eda4d24df218decb280f8c77a8150feec3ff0b60ad976ae0','customer','SYNCED',1,NULL,'2026-12-12 10:10:44.337960',NULL,'NONE',NULL,NULL,NULL),(2,5,'DCF968E541FE443C337454F974811404E6','Đăng Đỗ Ngọc','0123456789','Hồ Gươm Plaza, Đường Trần Phú, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam',NULL,NULL,NULL,'dang 21','01234567890','Hồ Tây, Hà Nội, 11214, Việt Nam',NULL,NULL,NULL,1.000,1.00,1.00,1.00,20000.00,'HOME_PICKUP','ONLINE',NULL,5,NULL,NULL,NULL,NULL,'2026-12-12 10:25:11.600174','CASH','SENDER',0.00,'customer:5','966cf536-8bd4-4632-a5fa-1067b1138c5c','e12f2d81bb87c0eb761ef81daa8bec6a8c757c6ec7afe44ba8996f00bd96bb36','customer','SYNCED',1,NULL,'2026-12-12 10:25:12.417018',NULL,'NONE',NULL,NULL,NULL),(3,5,'DC2ACAB0FC6A4ACBFE982ED3DD26916FA9','Đăng Đỗ Ngọc','0123456789','Yên Xá, Phường Thanh Liệt, Hữu Lê, Hà Nội, 12510, Việt Nam',20.9695579,105.7955142,NULL,'1','01324567899','PTIT Canteen, Ngõ 6 Phố Nguyễn Văn Trỗi, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam',20.9813872,105.7866943,NULL,20.000,20.00,20.00,20.00,115000.00,'HOME_PICKUP','ONLINE',NULL,5,NULL,NULL,NULL,NULL,'2026-12-16 14:54:21.316765','CASH','SENDER',0.00,'customer:5','de67124b-cb23-4590-8b3d-a18b766df762','738b40ae4c17cf99bd4b3eed10e5c51c1f7ce17a185ebe32cdcc1be669160435','customer','SYNCED',1,NULL,'2026-12-16 14:54:23.360426',NULL,'NONE',NULL,NULL,NULL),(4,5,'DC88F5E54043B978B08DC7FD7929D9A9A5','Đăng Đỗ Ngọc','0123456789','Yên Xá, Phường Thanh Liệt, Hữu Lê, Hà Nội, 12510, Việt Nam',NULL,NULL,NULL,'2','01324567899','PTIT Canteen, Ngõ 6 Phố Nguyễn Văn Trỗi, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam',NULL,NULL,NULL,20.000,20.00,20.00,20.00,115000.00,'DROP_OFF','ONLINE',1,5,NULL,NULL,NULL,NULL,'2026-12-17 15:23:30.923147','CASH','SENDER',0.00,'customer:5','1013318a-a8a4-43a1-9935-6734efc409f4','dae082efe536ec9d671d59dcedb45cf66f2bf8155ba4c5dcc1ab38ffdd43e99b','customer','SYNCED',1,NULL,'2026-12-17 15:23:32.552808',NULL,'NONE',NULL,NULL,NULL),(5,5,'DC30795DE7CEAA486FC5EE53D36D77850B','Đăng Đỗ Ngọc','0123456789','Trường Đại học Kiến trúc Hà Nội (cơ sở Vĩnh Phúc), Đường Nguyễn Văn Linh, Phường Xuân Hòa, Đồng Xuân, Tỉnh Phú Thọ, 84211, Việt Nam',21.2799692,105.7279591,NULL,'3','01324567899','PTIT Canteen, Ngõ 6 Phố Nguyễn Văn Trỗi, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam',NULL,NULL,NULL,30.000,30.00,10.00,10.00,165000.00,'HOME_PICKUP','ONLINE',NULL,5,NULL,NULL,NULL,NULL,'2026-12-19 05:21:05.213714','CASH','RECIPIENT',30000000.00,'customer:5','23432930-0649-4ce9-a8d2-d424ff1cbaa9','5af8a5ab3c8ba38f68107e557f4c82725fc72ff90e723c0f0115c7fa1a11c328','customer','SYNCED',1,NULL,'2026-12-19 05:21:05.699335',NULL,'NONE',NULL,NULL,NULL);
/*!40000 ALTER TABLE `shipments` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `user_roles`
--

DROP TABLE IF EXISTS `user_roles`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `user_id` bigint NOT NULL,
  `role_id` int NOT NULL,
  PRIMARY KEY (`user_id`,`role_id`),
  KEY `fk_user_roles_role` (`role_id`),
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`),
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `user_roles`
--

LOCK TABLES `user_roles` WRITE;
/*!40000 ALTER TABLE `user_roles` DISABLE KEYS */;
INSERT INTO `user_roles` VALUES (1,1),(2,1),(3,1),(4,1),(5,1),(6,1);
/*!40000 ALTER TABLE `user_roles` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `user_id` bigint NOT NULL AUTO_INCREMENT,
  `full_name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `phone` varchar(20) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `address` varchar(500) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `refresh_token_hash` varchar(64) DEFAULT NULL,
  `refresh_expires_at` datetime(6) DEFAULT NULL,
  `auth_version` bigint NOT NULL DEFAULT '0',
  `created_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  `updated_at` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `uq_users_email` (`email`),
  UNIQUE KEY `uq_users_phone` (`phone`),
  CONSTRAINT `ck_users_auth_version` CHECK ((`auth_version` >= 0)),
  CONSTRAINT `ck_users_refresh_pair` CHECK ((((`refresh_token_hash` is null) and (`refresh_expires_at` is null)) or ((`refresh_token_hash` is not null) and (`refresh_expires_at` is not null))))
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
INSERT INTO `users` VALUES (1,'Khach Test DC','khach888903@gmail.com','0912888903','$2a$10$4wjVbA8SrN5TciYedUmcbe/zYwRzobF9fgxx31UvHcObE0esmkTXa',NULL,1,NULL,NULL,0,'2026-12-12 09:33:25.665161','2026-12-12 09:33:25.665161'),(2,'Khach Test DC','khach576834@gmail.com','0912576834','$2a$10$8R1WlXy1BpOTXXBbTWPdy.vGyE2tdco7GK.WH0OD6PFEWHMHFsSMK',NULL,1,'9cd8024f7647d53464cd4289bc53d2dfb774bb856b78b699928c82d0a4dd389c','2026-12-19 09:34:18.793253',1,'2026-12-12 09:34:12.387081','2026-12-12 09:34:18.793253'),(3,'Test Map','test573119@gmail.com','0913573119','$2a$10$f8QSe2jrkyim.I4MjUmMjeKbdh1dtVUQ12mITUMceAx4xWT1Kycga',NULL,1,'43b1e74b2d2a5e8ce7f9c36301d7c20301f4155e09b05983b5cbe53be133f793','2026-12-19 09:34:53.420488',1,'2026-12-12 09:34:46.016953','2026-12-12 09:34:53.420488'),(4,'Khach Test DC','khach725714@gmail.com','0914725714','$2a$10$bwaMNwvJutAx8MsDV830c.rYv5TyAtGZBkzHQbJ1uZS8c35XwN5we',NULL,1,'439106edfc209bcd6449509dc3bbf2c800b86c28565aaea863c3d308ec1f14cf','2026-12-19 09:35:32.358759',1,'2026-12-12 09:35:28.704884','2026-12-12 09:35:32.358759'),(5,'Đăng Đỗ Ngọc','customer@gmail.com','0123456789','$2a$10$YxNwkTqplZ6g9fPamJwLyeIRlgeFENusQkekXUBd8.2ctYIVeJlQe',NULL,1,'b5f84d4ac3a6fdcd05573f53ba3b1a8611c6f409b9d85a7a88fbc12df7e264b0','2026-12-26 06:41:09.360704',4,'2026-12-12 10:03:22.918502','2026-12-19 06:41:09.360704'),(6,'Nguyễn Văn Khách','khachhang_1797246551621@gmail.com','0912345678','$2a$10$tH1Moa4GBXTUXM7zVJ6sJ.6WEF4A1rBN3NvEXnu3es8ih9QFU.myC',NULL,1,'f2e6c0545659b5f4ff294933359644f217c14412f04aee2255dc19f0fdd6bf69','2026-12-21 11:09:23.392740',1,'2026-12-14 11:09:11.824061','2026-12-14 11:09:23.392740');
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-12-23 16:55:41
