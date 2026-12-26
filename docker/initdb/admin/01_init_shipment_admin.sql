--
-- PostgreSQL database dump
--

\restrict R8B09wtAgFmCrQH9EMIbyGEBvLKfAMMwDiF8IrVGRu1HPjPue1qSTInJRzgiCUD

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: pgcrypto; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA public;


--
-- Name: EXTENSION pgcrypto; Type: COMMENT; Schema: -; Owner: -
--

COMMENT ON EXTENSION pgcrypto IS 'cryptographic functions';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: shipper_locations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipper_locations (
    location_id bigint NOT NULL,
    user_id bigint NOT NULL,
    latitude double precision NOT NULL,
    longitude double precision NOT NULL,
    accuracy_m double precision,
    speed_mps double precision,
    heading_deg double precision,
    recorded_at timestamp with time zone NOT NULL,
    received_at timestamp with time zone NOT NULL,
    is_sharing boolean DEFAULT true NOT NULL,
    stopped_at timestamp with time zone
);


--
-- Name: shipper_locations_location_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipper_locations_location_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipper_locations_location_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipper_locations_location_id_seq OWNED BY public.shipper_locations.location_id;


--
-- Name: shippers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shippers (
    shipper_id bigint NOT NULL,
    user_id bigint NOT NULL,
    area character varying(255),
    vehicle_plate character varying(50),
    identity_number character varying(20),
    notes text,
    created_at timestamp with time zone,
    updated_at timestamp with time zone,
    deleted_at timestamp with time zone
);


--
-- Name: shippers_shipper_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shippers_shipper_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shippers_shipper_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shippers_shipper_id_seq OWNED BY public.shippers.shipper_id;


--
-- Name: staff_account_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_account_roles (
    user_id bigint NOT NULL,
    role_id bigint NOT NULL
);


--
-- Name: staff_accounts; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_accounts (
    user_id bigint NOT NULL,
    full_name character varying(255) NOT NULL,
    email character varying(255) NOT NULL,
    phone character varying(30),
    password character varying(255) NOT NULL,
    address character varying(500),
    status character varying(30) DEFAULT 'active'::character varying NOT NULL,
    created_at timestamp with time zone,
    updated_at timestamp with time zone
);


--
-- Name: staff_accounts_user_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.staff_accounts_user_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: staff_accounts_user_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.staff_accounts_user_id_seq OWNED BY public.staff_accounts.user_id;


--
-- Name: staff_roles; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.staff_roles (
    role_id bigint NOT NULL,
    role_name character varying(100) NOT NULL
);


--
-- Name: staff_roles_role_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.staff_roles_role_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: staff_roles_role_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.staff_roles_role_id_seq OWNED BY public.staff_roles.role_id;


--
-- Name: shipper_locations location_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipper_locations ALTER COLUMN location_id SET DEFAULT nextval('public.shipper_locations_location_id_seq'::regclass);


--
-- Name: shippers shipper_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shippers ALTER COLUMN shipper_id SET DEFAULT nextval('public.shippers_shipper_id_seq'::regclass);


--
-- Name: staff_accounts user_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_accounts ALTER COLUMN user_id SET DEFAULT nextval('public.staff_accounts_user_id_seq'::regclass);


--
-- Name: staff_roles role_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_roles ALTER COLUMN role_id SET DEFAULT nextval('public.staff_roles_role_id_seq'::regclass);


--
-- Data for Name: shipper_locations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipper_locations (location_id, user_id, latitude, longitude, accuracy_m, speed_mps, heading_deg, recorded_at, received_at, is_sharing, stopped_at) FROM stdin;
10	6	20.978729	105.791466	12	4.5	255	2026-12-16 15:30:58.251+00	2026-12-16 15:30:58.258009+00	f	2026-12-17 14:45:36.952857+00
1	2	20.97890366094541	105.7912069933324	95	\N	\N	2026-12-12 10:11:32.649+00	2026-12-12 10:11:32.656285+00	f	2026-12-12 10:25:15.57714+00
11	7	21.045701	105.875949	12	4.5	285	2026-12-16 15:30:58.311+00	2026-12-16 15:30:58.315303+00	f	2026-12-19 06:54:38.128364+00
12	8	16.06058	108.211095	10	6.5	270	2026-12-19 10:37:37.707+00	2026-12-19 10:37:37.711844+00	f	2026-12-23 16:10:29.837734+00
14	10	10.769557	106.702988	10	6.5	30	2026-12-19 10:37:37.763+00	2026-12-19 10:37:37.76691+00	f	2026-12-23 16:10:29.897443+00
15	11	10.801521	106.647579	12	4.5	45	2026-12-16 15:30:58.542+00	2026-12-16 15:30:58.546054+00	f	2026-12-23 16:10:29.954725+00
16	12	10.850386	106.765339	12	4.5	75	2026-12-16 15:30:58.599+00	2026-12-16 15:30:58.603072+00	f	2026-12-23 16:10:30.01022+00
17	13	10.801209	106.71168	12	4.5	90	2026-12-16 15:30:43.07+00	2026-12-16 15:30:43.075253+00	f	2026-12-23 16:10:30.072443+00
8	4	21.0145	105.8256	8	8.5	278.2	2026-12-23 16:41:34.937+00	2026-12-23 16:41:34.942955+00	t	\N
9	5	20.978886294075593	105.79119523350231	95	\N	\N	2026-12-17 14:57:11.693+00	2026-12-17 14:57:11.706264+00	f	2026-12-19 06:53:32.644149+00
13	9	16.071893	108.234346	12	4.5	345	2026-12-16 15:30:58.426+00	2026-12-16 15:30:58.43137+00	f	2026-12-19 06:43:56.043939+00
\.


--
-- Data for Name: shippers; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shippers (shipper_id, user_id, area, vehicle_plate, identity_number, notes, created_at, updated_at, deleted_at) FROM stdin;
1	2					2026-12-12 09:53:27.434709+00	2026-12-12 09:53:27.434709+00	\N
2	4	Hà Nội - Cầu Giấy	29B1-10001	001200000001	Shipper khu vực Hà Nội - Cầu Giấy	2026-12-16 14:24:07.685442+00	2026-12-16 14:24:07.685442+00	\N
3	5	Hà Nội - Thanh Xuân	29B1-10002	001200000002	Shipper khu vực Hà Nội - Thanh Xuân	2026-12-16 14:24:07.838436+00	2026-12-16 14:24:07.838436+00	\N
4	6	Hà Nội - Hà Đông	29B1-10003	001200000003	Shipper khu vực Hà Nội - Hà Đông	2026-12-16 14:24:07.961179+00	2026-12-16 14:24:07.961179+00	\N
5	7	Hà Nội - Long Biên	29B1-10004	001200000004	Shipper khu vực Hà Nội - Long Biên	2026-12-16 14:24:08.084984+00	2026-12-16 14:24:08.084984+00	\N
6	8	Đà Nẵng - Hải Châu	43D1-10005	001200000005	Shipper khu vực Đà Nẵng - Hải Châu	2026-12-16 14:24:08.19225+00	2026-12-16 14:24:08.19225+00	\N
7	9	Đà Nẵng - Sơn Trà	43D1-10006	001200000006	Shipper khu vực Đà Nẵng - Sơn Trà	2026-12-16 14:24:08.289716+00	2026-12-16 14:24:08.289716+00	\N
8	10	TP.HCM - Quận 1	59C1-10007	001200000007	Shipper khu vực TP.HCM - Quận 1	2026-12-16 14:24:08.517888+00	2026-12-16 14:24:08.517888+00	\N
9	11	TP.HCM - Tân Bình	59C1-10008	001200000008	Shipper khu vực TP.HCM - Tân Bình	2026-12-16 14:24:08.621338+00	2026-12-16 14:24:08.621338+00	\N
10	12	TP.HCM - Thủ Đức	59C1-10009	001200000009	Shipper khu vực TP.HCM - Thủ Đức	2026-12-16 14:24:08.789867+00	2026-12-16 14:24:08.789867+00	\N
11	13	TP.HCM - Bình Thạnh	59C1-10010	001200000010	Shipper khu vực TP.HCM - Bình Thạnh	2026-12-16 14:24:08.94967+00	2026-12-16 14:24:08.94967+00	\N
\.


--
-- Data for Name: staff_account_roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.staff_account_roles (user_id, role_id) FROM stdin;
1	1
2	2
3	3
4	2
5	2
6	2
7	2
8	2
9	2
10	2
11	2
12	2
13	2
14	3
15	3
16	3
17	3
18	3
19	3
20	3
21	3
22	3
23	3
24	1
\.


--
-- Data for Name: staff_accounts; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.staff_accounts (user_id, full_name, email, phone, password, address, status, created_at, updated_at) FROM stdin;
16	Nhân viên kho 3	warehourse3@gmail.com	0902000003	$2a$10$BCiuvXKAKaCrKz5r2VGzSuOLjZCg4WGnvmTGICwc/KFdWL4U6/u2a	Số 250 Cộng Hòa, Quận Tân Bình, TP. Hồ Chí Minh	active	2026-12-16 14:24:10.238828+00	2026-12-16 14:24:10.240612+00
17	Nhân viên kho 4	warehourse4@gmail.com	0902000004	$2a$10$VfeQBAW4rUteseBXcMDpNuuxHi4xzhBv/WwLJKsLObtkp68rTUqdW	Số 165 Xuân Thủy, Quận Cầu Giấy, Hà Nội	active	2026-12-16 14:24:10.481476+00	2026-12-16 14:24:10.483382+00
2	a	shipper@gmail.com		$2a$10$OK8RbyUrRkMpy4Mdh6JoBOrwvF5wQWq4erUsGwWJ40g63bMLlp8tS		active	2026-12-12 09:53:27.432615+00	2026-12-12 09:53:27.438692+00
3	warehourse	warehourse@gmail.com		$2a$10$X276PfqHynZsbJLI1UUAuePQW.L6cp6FkRLcSCvAj4yB8f52YPcWm		active	2026-12-12 10:04:24.673842+00	2026-12-12 10:04:24.678017+00
18	Nhân viên kho 5	warehourse5@gmail.com	0902000005	$2a$10$d8Kyz7yiQu3RUjENrN6//e9QNAwK4en1cwp/Ji3syVOdLCEg/FXRW	Số 200 Nguyễn Trãi, Quận Thanh Xuân, Hà Nội	active	2026-12-16 14:24:10.690528+00	2026-12-16 14:24:10.692384+00
19	Nhân viên kho 6	warehourse6@gmail.com	0902000006	$2a$10$Zuh3jMQ02/0aIznMJ8T.7uO5EwTAjZxoYLPJVK8iigso6fa5b1QHe	Số 88 Nguyễn Văn Cừ, Quận Long Biên, Hà Nội	active	2026-12-16 14:24:10.867043+00	2026-12-16 14:24:10.869353+00
20	Nhân viên kho 7	warehourse7@gmail.com	0902000007	$2a$10$7Aibcfkm2BvhGv0NnWyQa.hfcexmojCpSUhRQUMymu/jZ4Bxv.w.q	Số 45 Ngô Quyền, Quận Sơn Trà, Đà Nẵng	active	2026-12-16 14:24:11.111162+00	2026-12-16 14:24:11.112862+00
4	Shipper 1	shipper1@gmail.com	0901000001	$2a$10$BXcs4m7wEjffkAZU35PWSOgAc3tt.qatbAa.gqsj3972QMX/SDgoK	Quận Cầu Giấy, Hà Nội	active	2026-12-16 14:24:07.66473+00	2026-12-16 14:24:07.706511+00
5	Shipper 2	shipper2@gmail.com	0901000002	$2a$10$C4DMkBgcA6u7ZXGe5K/tWeCeVXMw43fnMh/JvxKnZc6nCGz1/yZMy	Quận Thanh Xuân, Hà Nội	active	2026-12-16 14:24:07.837314+00	2026-12-16 14:24:07.840026+00
6	Shipper 3	shipper3@gmail.com	0901000003	$2a$10$biZPDG245sRsGIv7uNhQ8.pTgFbE.QX8aVSiYP1V9jVtf91fWDAeO	Quận Hà Đông, Hà Nội	active	2026-12-16 14:24:07.960675+00	2026-12-16 14:24:07.963401+00
7	Shipper 4	shipper4@gmail.com	0901000004	$2a$10$H.GQdCANmXQnn8DwJaXWGOQ9LWnYcu8XcJh8SLjNSpWtIXlNtqnbe	Quận Long Biên, Hà Nội	active	2026-12-16 14:24:08.084384+00	2026-12-16 14:24:08.087124+00
8	Shipper 5	shipper5@gmail.com	0901000005	$2a$10$9HV5dZNSed.o.of7W8lCBep3nXnK9jhhOss1c1zEL9b0TeekXZ8bO	Quận Hải Châu, Đà Nẵng	active	2026-12-16 14:24:08.191573+00	2026-12-16 14:24:08.193804+00
9	Shipper 6	shipper6@gmail.com	0901000006	$2a$10$yHoPyyi.KSviH7pXLw9LPex3ZM5aHrux2Uv2exWOXL4QFmrcd/CDS	Quận Sơn Trà, Đà Nẵng	active	2026-12-16 14:24:08.288659+00	2026-12-16 14:24:08.292081+00
10	Shipper 7	shipper7@gmail.com	0901000007	$2a$10$6JwaZwZHe1AwfPjVAMjxouZPA3tvQ5tDMJ2u/e41w6FZo0tEKjxiG	Quận 1, TP. Hồ Chí Minh	active	2026-12-16 14:24:08.517384+00	2026-12-16 14:24:08.52021+00
11	Shipper 8	shipper8@gmail.com	0901000008	$2a$10$2qwp/ZIenMREBF2840cAy.mtR/sb1sgtZ/VVw/Ye/dCLG.87.xsAW	Quận Tân Bình, TP. Hồ Chí Minh	active	2026-12-16 14:24:08.620689+00	2026-12-16 14:24:08.622893+00
12	Shipper 9	shipper9@gmail.com	0901000009	$2a$10$6upfiVBIzDgs9I/ogRPT6eUD9feeIyjTnIewNh.erkUFiGeqLEONi	TP. Thủ Đức, TP. Hồ Chí Minh	active	2026-12-16 14:24:08.789363+00	2026-12-16 14:24:08.791567+00
13	Shipper 10	shipper10@gmail.com	0901000010	$2a$10$7GcrwFodziGV5OeKfDYiSOUQeks3CczxDRGnttYsvSa3xtAtWD1dm	Quận Bình Thạnh, TP. Hồ Chí Minh	active	2026-12-16 14:24:08.948914+00	2026-12-16 14:24:08.951348+00
14	Nhân viên kho 1	warehourse1@gmail.com	0902000001	$2a$10$w4fTU.JuiHoiDh4Od1boi.ZrUrGJPswYaFGSoKFj/D3K/Pey3p74a	Số 1 Phạm Hùng, Quận Nam Từ Liêm, Hà Nội	active	2026-12-16 14:24:09.727186+00	2026-12-16 14:24:09.729805+00
15	Nhân viên kho 2	warehourse2@gmail.com	0902000002	$2a$10$rigev7Q9/fDdAUGm64dLBu5BqHF4enpCE.71RY9j6gXvhLyFwU7se	Số 120 Nguyễn Văn Linh, Quận Hải Châu, Đà Nẵng	active	2026-12-16 14:24:10.011196+00	2026-12-16 14:24:10.013356+00
21	Nhân viên kho 8	warehourse8@gmail.com	0902000008	$2a$10$ClIcxA1UazzoRnm0Kvuka./UDJUOfUc8m7kdU4mUv6jvFYW5BUYRW	Số 75 Lê Lợi, Quận 1, TP. Hồ Chí Minh	active	2026-12-16 14:24:11.339839+00	2026-12-16 14:24:11.342359+00
22	Nhân viên kho 9	warehourse9@gmail.com	0902000009	$2a$10$wEsUvWAfEpQTrHHSXy8e7uRZy.vc2tEODEWMvxpEo2ASY8eM3u7Dq	Số 180 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh	active	2026-12-16 14:24:11.576653+00	2026-12-16 14:24:11.578765+00
23	Nhân viên kho 10	warehourse10@gmail.com	0902000010	$2a$10$7BlXcPEJmH90J3rvkQXl4ud/Ma4v7TolrGYyvgCT9Z1eWTLIUagqK	Số 112 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh	active	2026-12-16 14:24:11.802917+00	2026-12-16 14:24:11.804503+00
24	admin2	admin2@gmail.com	0123456789	$2a$10$W7puRp3VVxA3wqgLXfZYseuPNqkgF1KUzsqv1ws6JzcphQJcPjGCa		active	2026-12-23 16:16:10.385022+00	2026-12-23 16:16:10.388242+00
1	Admin DC-Post	admin@gmail.com		$2a$10$ftFWV7H091RMd4GTOADv1.jf7SXtVX2r.9OF7Sqm2GD7QJXOIDVAa		active	2026-12-12 09:25:53.774189+00	2026-12-23 16:49:06.690245+00
\.


--
-- Data for Name: staff_roles; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.staff_roles (role_id, role_name) FROM stdin;
1	Admin
2	Shipper
3	WarehouseStaff
\.


--
-- Name: shipper_locations_location_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipper_locations_location_id_seq', 13740, true);


--
-- Name: shippers_shipper_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shippers_shipper_id_seq', 11, true);


--
-- Name: staff_accounts_user_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.staff_accounts_user_id_seq', 24, true);


--
-- Name: staff_roles_role_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.staff_roles_role_id_seq', 3, true);


--
-- Name: shipper_locations shipper_locations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipper_locations
    ADD CONSTRAINT shipper_locations_pkey PRIMARY KEY (location_id);


--
-- Name: shippers shippers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shippers
    ADD CONSTRAINT shippers_pkey PRIMARY KEY (shipper_id);


--
-- Name: staff_account_roles staff_account_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_account_roles
    ADD CONSTRAINT staff_account_roles_pkey PRIMARY KEY (user_id, role_id);


--
-- Name: staff_accounts staff_accounts_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_accounts
    ADD CONSTRAINT staff_accounts_pkey PRIMARY KEY (user_id);


--
-- Name: staff_roles staff_roles_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.staff_roles
    ADD CONSTRAINT staff_roles_pkey PRIMARY KEY (role_id);


--
-- Name: idx_shipper_locations_is_sharing; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipper_locations_is_sharing ON public.shipper_locations USING btree (is_sharing);


--
-- Name: idx_shipper_locations_received_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipper_locations_received_at ON public.shipper_locations USING btree (received_at);


--
-- Name: idx_shipper_locations_recorded_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipper_locations_recorded_at ON public.shipper_locations USING btree (recorded_at);


--
-- Name: idx_shipper_locations_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_shipper_locations_user_id ON public.shipper_locations USING btree (user_id);


--
-- Name: idx_shippers_deleted_at; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shippers_deleted_at ON public.shippers USING btree (deleted_at);


--
-- Name: idx_shippers_identity; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_shippers_identity ON public.shippers USING btree (identity_number) WHERE ((identity_number)::text <> ''::text);


--
-- Name: idx_shippers_user_id; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_shippers_user_id ON public.shippers USING btree (user_id);


--
-- Name: idx_staff_accounts_email; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_staff_accounts_email ON public.staff_accounts USING btree (email);


--
-- Name: idx_staff_accounts_status; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_staff_accounts_status ON public.staff_accounts USING btree (status);


--
-- Name: idx_staff_roles_role_name; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_staff_roles_role_name ON public.staff_roles USING btree (role_name);


--
-- Name: idx_users_phone; Type: INDEX; Schema: public; Owner: -
--

CREATE UNIQUE INDEX idx_users_phone ON public.staff_accounts USING btree (phone) WHERE ((phone)::text <> ''::text);


--
-- PostgreSQL database dump complete
--

\unrestrict R8B09wtAgFmCrQH9EMIbyGEBvLKfAMMwDiF8IrVGRu1HPjPue1qSTInJRzgiCUD

