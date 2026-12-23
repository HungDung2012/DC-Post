--
-- PostgreSQL database dump
--

\restrict sAzzRmC7wqxdCz3Gayfrrof0GgAxXQU1dqhhgOwjMoy00zBHZMcgaSN5UrENKA1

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

SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: manager_product_warehouse_schema_migrations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.manager_product_warehouse_schema_migrations (
    version bigint NOT NULL,
    dirty boolean NOT NULL
);


--
-- Name: shipment_assignment_offers; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_assignment_offers (
    offer_id integer NOT NULL,
    shipment_id integer NOT NULL,
    shipper_id integer NOT NULL,
    status character varying(32) NOT NULL,
    decline_reason text DEFAULT ''::text NOT NULL,
    offered_at timestamp with time zone DEFAULT now() NOT NULL,
    responded_at timestamp with time zone
);


--
-- Name: shipment_assignment_offers_offer_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipment_assignment_offers_offer_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipment_assignment_offers_offer_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipment_assignment_offers_offer_id_seq OWNED BY public.shipment_assignment_offers.offer_id;


--
-- Name: shipment_idempotency_records; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_idempotency_records (
    record_id integer NOT NULL,
    operation_type character varying(32) NOT NULL,
    tracking_code character varying(255) NOT NULL,
    idempotency_key character varying(128) NOT NULL,
    payload_hash character varying(64) NOT NULL,
    outcome character varying(32) NOT NULL,
    reason text DEFAULT ''::text NOT NULL,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: shipment_idempotency_records_record_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipment_idempotency_records_record_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipment_idempotency_records_record_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipment_idempotency_records_record_id_seq OWNED BY public.shipment_idempotency_records.record_id;


--
-- Name: shipment_operations; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_operations (
    shipment_id integer NOT NULL,
    tracking_code character varying(255) NOT NULL,
    shipper_id integer,
    status_id integer NOT NULL,
    current_warehouse_id integer,
    delivered_at timestamp with time zone,
    accepted_at timestamp with time zone DEFAULT now() NOT NULL,
    updated_at timestamp with time zone DEFAULT now() NOT NULL,
    assignment_status character varying(32) DEFAULT 'UNASSIGNED'::character varying NOT NULL,
    offered_shipper_id integer,
    offered_at timestamp with time zone,
    destination_warehouse_id integer,
    next_warehouse_id integer,
    pending_receive_warehouse_id integer
);


--
-- Name: shipment_statuses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_statuses (
    status_id integer NOT NULL,
    status_code character varying(255) NOT NULL,
    status_name character varying(255) NOT NULL
);


--
-- Name: shipment_statuses_status_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipment_statuses_status_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipment_statuses_status_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipment_statuses_status_id_seq OWNED BY public.shipment_statuses.status_id;


--
-- Name: shipment_tracking_events; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_tracking_events (
    event_id integer NOT NULL,
    shipment_id integer NOT NULL,
    status_id integer NOT NULL,
    warehouse_id integer,
    scanned_by integer NOT NULL,
    from_warehouse_id integer,
    scanned_at timestamp with time zone DEFAULT now() NOT NULL,
    note text DEFAULT ''::text NOT NULL,
    assigned_shipper_id integer
);


--
-- Name: shipment_tracking_events_event_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipment_tracking_events_event_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipment_tracking_events_event_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipment_tracking_events_event_id_seq OWNED BY public.shipment_tracking_events.event_id;


--
-- Name: shipment_transfer_legs; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.shipment_transfer_legs (
    leg_id integer NOT NULL,
    shipment_id integer NOT NULL,
    sequence_no integer NOT NULL,
    leg_type character varying(32) NOT NULL,
    from_warehouse_id integer,
    to_warehouse_id integer,
    status character varying(32) NOT NULL,
    shipper_id integer,
    completed_at timestamp with time zone,
    created_at timestamp with time zone DEFAULT now() NOT NULL
);


--
-- Name: shipment_transfer_legs_leg_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipment_transfer_legs_leg_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipment_transfer_legs_leg_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipment_transfer_legs_leg_id_seq OWNED BY public.shipment_transfer_legs.leg_id;


--
-- Name: shipments_shipment_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.shipments_shipment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: shipments_shipment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.shipments_shipment_id_seq OWNED BY public.shipment_operations.shipment_id;


--
-- Name: warehouse_staff; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warehouse_staff (
    warehouse_id integer NOT NULL,
    user_id integer NOT NULL
);


--
-- Name: warehouses; Type: TABLE; Schema: public; Owner: -
--

CREATE TABLE public.warehouses (
    warehouse_id integer NOT NULL,
    warehouse_name character varying(255) NOT NULL,
    address character varying(255) NOT NULL,
    is_drop_off boolean DEFAULT true NOT NULL,
    latitude double precision,
    longitude double precision,
    address_note character varying(500) DEFAULT ''::character varying NOT NULL,
    warehouse_type character varying(32) DEFAULT 'BRANCH'::character varying NOT NULL,
    region_code character varying(64) DEFAULT ''::character varying NOT NULL,
    parent_hub_id integer
);


--
-- Name: warehouses_warehouse_id_seq; Type: SEQUENCE; Schema: public; Owner: -
--

CREATE SEQUENCE public.warehouses_warehouse_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


--
-- Name: warehouses_warehouse_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: -
--

ALTER SEQUENCE public.warehouses_warehouse_id_seq OWNED BY public.warehouses.warehouse_id;


--
-- Name: shipment_assignment_offers offer_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_assignment_offers ALTER COLUMN offer_id SET DEFAULT nextval('public.shipment_assignment_offers_offer_id_seq'::regclass);


--
-- Name: shipment_idempotency_records record_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_idempotency_records ALTER COLUMN record_id SET DEFAULT nextval('public.shipment_idempotency_records_record_id_seq'::regclass);


--
-- Name: shipment_operations shipment_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_operations ALTER COLUMN shipment_id SET DEFAULT nextval('public.shipments_shipment_id_seq'::regclass);


--
-- Name: shipment_statuses status_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_statuses ALTER COLUMN status_id SET DEFAULT nextval('public.shipment_statuses_status_id_seq'::regclass);


--
-- Name: shipment_tracking_events event_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_tracking_events ALTER COLUMN event_id SET DEFAULT nextval('public.shipment_tracking_events_event_id_seq'::regclass);


--
-- Name: shipment_transfer_legs leg_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_transfer_legs ALTER COLUMN leg_id SET DEFAULT nextval('public.shipment_transfer_legs_leg_id_seq'::regclass);


--
-- Name: warehouses warehouse_id; Type: DEFAULT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouses ALTER COLUMN warehouse_id SET DEFAULT nextval('public.warehouses_warehouse_id_seq'::regclass);


--
-- Data for Name: manager_product_warehouse_schema_migrations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.manager_product_warehouse_schema_migrations (version, dirty) FROM stdin;
10	f
\.


--
-- Data for Name: shipment_assignment_offers; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_assignment_offers (offer_id, shipment_id, shipper_id, status, decline_reason, offered_at, responded_at) FROM stdin;
1	1	2	DECLINED		2026-12-12 10:13:36.497784+00	2026-12-12 10:14:16.563808+00
2	2	2	ACCEPTED		2026-12-12 10:25:13.037547+00	2026-12-12 10:27:58.926904+00
3	3	6	CANCELLED		2026-12-16 14:54:23.87698+00	2026-12-16 15:02:52.065482+00
6	3	6	ACCEPTED		2026-12-16 15:02:53.191556+00	2026-12-16 15:04:12.363168+00
7	3	6	ACCEPTED		2026-12-17 14:44:28.165034+00	2026-12-17 14:45:19.866535+00
8	3	5	ACCEPTED		2026-12-17 14:47:39.133486+00	2026-12-17 14:54:58.602918+00
9	3	4	CANCELLED		2026-12-17 14:56:20.375604+00	2026-12-17 14:56:27.259065+00
10	4	8	CANCELLED		2026-12-17 15:23:33.032946+00	2026-12-17 15:26:59.5463+00
11	5	8	DECLINED		2026-12-19 05:21:05.74473+00	2026-12-19 06:41:25.454374+00
12	5	9	ACCEPTED		2026-12-19 06:41:25.454374+00	2026-12-19 06:43:30.023136+00
14	5	10	ACCEPTED		2026-12-19 06:46:03.437064+00	2026-12-19 06:46:24.053443+00
15	5	10	ACCEPTED		2026-12-19 06:47:13.670551+00	2026-12-19 06:47:32.231123+00
4	2	4	ACCEPTED		2026-12-16 15:02:35.499389+00	2026-12-19 06:53:08.109185+00
5	1	7	ACCEPTED		2026-12-16 15:02:36.451199+00	2026-12-19 06:53:47.143205+00
13	4	8	ACCEPTED		2026-12-19 06:46:02.102568+00	2026-12-19 06:54:44.379541+00
\.


--
-- Data for Name: shipment_idempotency_records; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_idempotency_records (record_id, operation_type, tracking_code, idempotency_key, payload_hash, outcome, reason, created_at) FROM stdin;
1	SUBMIT	DC02262521D7C3B692306A82F60863C05F	shipment:DC02262521D7C3B692306A82F60863C05F	37ba8930742f61161ab6fb797acaba50f0e9e1a98edee596ac37820ab80922bb	CONFIRMED		2026-12-12 10:10:44.929127+00
2	SUBMIT	DCF968E541FE443C337454F974811404E6	shipment:DCF968E541FE443C337454F974811404E6	2efb8ba6476510fe3095d855a420f8cb468d889104532110daf7e4b808ceaa65	CONFIRMED		2026-12-12 10:25:13.02556+00
3	STATUS	DCF968E541FE443C337454F974811404E6	e1870cec-31b9-4530-a1d9-e90ba90a371f	28eb838bba1444dbd925119d59abe160a1174dc11814e3e09e38fec7e33851ee	CONFIRMED		2026-12-12 10:28:01.662318+00
4	STATUS	DC02262521D7C3B692306A82F60863C05F	e3f467e1-e001-43ec-85aa-57a5ffe907d8	fe8e8086bcf823622a2c1f806b94251afaf4e7167ab5a53d7ba6ff85cff67c02	CONFIRMED		2026-12-12 10:28:03.155+00
5	SUBMIT	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	shipment:DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	afab4ae480669fe674d7d38c2a8bef07491b2a6c92014097443fe1595e1c31a2	CONFIRMED		2026-12-16 14:54:23.864411+00
6	STATUS	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	74504e7f-7165-4cec-b5e1-314e3436061e	2098b6b11d90aff46d879aeaea7cc80f4e993909b9f69491340a903bab2a000b	CONFIRMED		2026-12-16 15:04:15.175431+00
7	HANDOVER	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	b60d829b8f3015dabea63980fc5a7bd3	8b0fa17b38438043fca8f1f021b67a3f29c45f1bf9d349952a752d6c7b1bd007	CONFIRMED	6	2026-12-16 15:04:20.425375+00
8	RECEIVE	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	5724b1e3f1c0bcedca05b04ea49207c2	14a24453f473f7a6f2f7072b6d02d4083fc7fc2007d3262dce7460aa9664a065	CONFIRMED	1	2026-12-16 15:11:42.732211+00
9	HANDOVER	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	d8918e4c72b42f4a9d409bd287b4efc0	b6672135b77c1443e2145f0340cb806e1b42a0320d1b985c5070cc3cfc0b9ae2	CONFIRMED	6	2026-12-17 14:45:32.251538+00
10	RECEIVE	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	2d9072dd123a37cd837a48a43c2e8b51	78d29a962d939514a58607231558a4e1134841554406bc5307f9a48ec3066372	CONFIRMED	1	2026-12-17 14:46:32.658593+00
11	RECEIVE	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	44096bd2e5d3278ec993910b12831ef8	31d6c36bc28a46ffa369441417b1cb687de10ec58ebb4cec8dd8a55795d2459b	CONFIRMED	1	2026-12-17 14:47:07.954858+00
12	RECEIVE	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	1223364ad995ceb21861a36b37f3385b	3071c341a3ffde2f72568948bd1ccf40cb22e62e8c191b9ae0c005a17826cc52	CONFIRMED	1	2026-12-17 14:47:30.619371+00
13	HANDOVER	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	c627f4beca1f8b38328aa5da11b60a85	4d66d9973cef2b4a3117c4c7195d8bebd6e073cdadb52d23999bfa2cc0517e62	CONFIRMED	5	2026-12-17 14:55:06.188293+00
14	RECEIVE	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	e5e8956810f1d8164fc82c65c113cd67	a1218ca58144041728a00fccba02de9931b1aa8ec7ba959ca5becf3c98a07db0	CONFIRMED	1	2026-12-17 14:55:48.050584+00
15	STATUS	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	8badae02-4aae-4872-bb24-007679d7db09	82757dd72fe300619a051a211bb98cdbd89b28c95ad0530c7971b034546a0140	CONFIRMED		2026-12-17 14:57:09.546736+00
16	STATUS	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	d649746b-7247-4385-95fe-a251f5b72918	a830f653d9cd1b31b43235057cccddaccfbc5f14a06de55cb93b3cd9bcdbded3	CONFIRMED		2026-12-17 14:57:13.398855+00
17	SUBMIT	DC88F5E54043B978B08DC7FD7929D9A9A5	shipment:DC88F5E54043B978B08DC7FD7929D9A9A5	5719b83865c8f5e113e9067846d09001495d491513dabf6fbd98533f6350df6c	CONFIRMED		2026-12-17 15:23:33.026821+00
18	RECEIVE	DC88F5E54043B978B08DC7FD7929D9A9A5	5354c202c761e0869aac0e81bd61e959	c4a0336a31bd6a71b3873332bb07d1b26e48a0d895efc66bc39546366122837a	CONFIRMED	1	2026-12-17 15:26:59.5463+00
19	RECEIVE	DC88F5E54043B978B08DC7FD7929D9A9A5	338fbc14bfa15bff7821068ad67df684	75e3615d02fb24f523799d26ebb083eea6596f45d9c347f5ecb9d365d6cd545c	CONFIRMED	1	2026-12-17 15:27:33.995798+00
20	RECEIVE	DC88F5E54043B978B08DC7FD7929D9A9A5	65606df4e3ec4aab52bb6bdc65c6b357	5a67a707e178572e429b0efe2f1604ad1cf7be6369f5792d218aed2aa1b2a853	CONFIRMED	1	2026-12-17 15:27:40.071505+00
21	SUBMIT	DC30795DE7CEAA486FC5EE53D36D77850B	shipment:DC30795DE7CEAA486FC5EE53D36D77850B	ba44bb5e6c9bf5bc677bd5f840b5cb5d8a3da5f6afd816b0a63175dc6e96dc47	CONFIRMED		2026-12-19 05:21:05.72423+00
22	STATUS	DC30795DE7CEAA486FC5EE53D36D77850B	e4a48dc0-0aeb-43a6-900c-be0881c8903c	0f80437b06540929e0fed0686efb49680a35f9d0dea72f43cb33ba9981f7b2f5	CONFIRMED		2026-12-19 06:43:37.763165+00
23	HANDOVER	DC30795DE7CEAA486FC5EE53D36D77850B	636301295790a04b2a0d94d5cf936d82	dfe3d2a7fa0c0cc69525c63b28841281ebc257f913847fe8f09e2b9bf90853c2	CONFIRMED	9	2026-12-19 06:43:42.727479+00
24	RECEIVE	DC30795DE7CEAA486FC5EE53D36D77850B	bc4452670002e9876078a6bac2654777	ce4aadab287c750b43b96326eca0569b32476afc0629623dcb8eb96167031d75	CONFIRMED	1	2026-12-19 06:44:34.577713+00
25	HANDOVER	DC30795DE7CEAA486FC5EE53D36D77850B	b6af2cbddba2e0498580f27fd5ec459f	502d6005e6cb05173a43049f76d251a00e945e4959ba777cca8bce3b8a742ff1	CONFIRMED	10	2026-12-19 06:46:35.494256+00
26	RECEIVE	DC30795DE7CEAA486FC5EE53D36D77850B	ee337bac1f374702d3ed0232165111e2	debb98a23e3d1730d2a9f8c14e6ea5f4bcb84f36b2ff123b0c26a38d8697cf5a	CONFIRMED	1	2026-12-19 06:46:55.652296+00
27	STATUS	DC30795DE7CEAA486FC5EE53D36D77850B	3ddb4329-2ded-4087-a5d1-66fbc9037b1b	11632ba1b580aebec121dbb486b12d96f64acb249c049e055a5c7e69bd9ae10e	CONFIRMED		2026-12-19 06:47:36.742392+00
28	STATUS	DC30795DE7CEAA486FC5EE53D36D77850B	e8689374-30e1-4605-a10f-0a4ca00ab473	aad6c100a7710bf67b511ca7bb52f02ce450ff282a6a796c0aabe6c4f2de020d	CONFIRMED		2026-12-19 06:47:55.598361+00
29	STATUS	DCF968E541FE443C337454F974811404E6	a281bb8c-dda6-4573-b84a-0bb3e466e3cb	a8ba72b6a20c066df9563b9335770d291fe65c7b96039487bb0b17a647366079	CONFIRMED		2026-12-19 06:53:22.873217+00
30	STATUS	DCF968E541FE443C337454F974811404E6	fcd53f0b-42a5-4a60-97ec-38fb4f029352	d51a11d5d95bffd7051a3d04e8ea57bfb95b01ab0c0cd989b971280e0249ec86	CONFIRMED		2026-12-19 06:53:26.158618+00
31	STATUS	DC02262521D7C3B692306A82F60863C05F	f00600a8-5c93-4cb1-bbc1-6ea659bbe9b2	eece82569df130a51e6b1a12ef47656bc72be5dd3feea361c1f4d721433b7317	CONFIRMED		2026-12-19 06:53:49.05138+00
32	STATUS	DC02262521D7C3B692306A82F60863C05F	f357f761-71cb-4eb7-8efc-9820c5058d28	921b1a0d5604416d3dcb082339f2ecc4876967e616e2396a28a0c3a86ca0588b	CONFIRMED		2026-12-19 06:53:51.469003+00
33	STATUS	DC88F5E54043B978B08DC7FD7929D9A9A5	13411389-fb3d-4b3d-9d30-b5167daf1e87	7ed276d1ab9d2c049a6e2e324205039da085b1184b1b78156fb919ad5ce54d45	CONFIRMED		2026-12-19 06:54:46.27798+00
34	STATUS	DC88F5E54043B978B08DC7FD7929D9A9A5	b00dc9cf-982c-40ce-8d9b-687b562e6194	0dcfe714317f43e52f8ba7f12e6a7c13692715b2c2b97c22ba7ecb2f24f633ff	CONFIRMED		2026-12-19 06:54:48.443746+00
\.


--
-- Data for Name: shipment_operations; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_operations (shipment_id, tracking_code, shipper_id, status_id, current_warehouse_id, delivered_at, accepted_at, updated_at, assignment_status, offered_shipper_id, offered_at, destination_warehouse_id, next_warehouse_id, pending_receive_warehouse_id) FROM stdin;
5	DC30795DE7CEAA486FC5EE53D36D77850B	10	4	2	2026-12-19 06:47:55.600727+00	2026-12-19 05:21:05.72423+00	2026-12-19 06:47:55.601454+00	ACCEPTED	\N	\N	2	\N	\N
2	DCF968E541FE443C337454F974811404E6	4	4	\N	2026-12-19 06:53:26.161117+00	2026-12-12 10:25:13.02556+00	2026-12-19 06:53:26.161609+00	ACCEPTED	\N	\N	\N	\N	\N
3	DC2ACAB0FC6A4ACBFE982ED3DD26916FA9	5	4	2	2026-12-17 14:57:13.401168+00	2026-12-16 14:54:23.864411+00	2026-12-17 14:57:13.40182+00	ACCEPTED	\N	\N	2	\N	\N
1	DC02262521D7C3B692306A82F60863C05F	7	4	\N	2026-12-19 06:53:51.471196+00	2026-12-12 10:10:44.929127+00	2026-12-19 06:53:51.471702+00	ACCEPTED	\N	\N	\N	\N	\N
4	DC88F5E54043B978B08DC7FD7929D9A9A5	8	4	2	2026-12-19 06:54:48.445811+00	2026-12-17 15:23:33.026821+00	2026-12-19 06:54:48.446206+00	ACCEPTED	\N	\N	2	\N	\N
\.


--
-- Data for Name: shipment_statuses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_statuses (status_id, status_code, status_name) FROM stdin;
1	CREATED	Đã tạo vận đơn
2	IN_TRANSIT	Đang vận chuyển
3	OUT_FOR_DELIVERY	Đang giao hàng
4	DELIVERED	Đã giao hàng
5	RETURNED	Đã hoàn hàng
6	DELIVERY_FAILED	Giao thất bại
7	CANCELLED	Đã hủy
\.


--
-- Data for Name: shipment_tracking_events; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_tracking_events (event_id, shipment_id, status_id, warehouse_id, scanned_by, from_warehouse_id, scanned_at, note, assigned_shipper_id) FROM stdin;
1	1	1	\N	0	\N	2026-12-12 10:10:44.938304+00		\N
2	1	1	\N	0	\N	2026-12-12 10:14:24.753444+00	Assigned shipper	2
3	2	1	\N	0	\N	2026-12-12 10:25:13.034763+00		\N
4	2	1	\N	0	\N	2026-12-12 10:27:58.932581+00	Assigned shipper (accepted)	2
5	2	2	\N	2	\N	2026-12-12 10:28:01.665063+00		2
6	1	2	\N	2	\N	2026-12-12 10:28:03.157375+00		2
7	3	1	\N	0	\N	2026-12-16 14:54:23.872536+00		\N
8	3	1	\N	0	\N	2026-12-16 15:02:52.070282+00	Assigned shipper	7
9	3	1	\N	0	\N	2026-12-16 15:04:12.368102+00	Assigned shipper (accepted)	6
10	3	2	\N	6	\N	2026-12-16 15:04:15.178666+00		6
11	3	2	6	6	\N	2026-12-16 15:04:20.430227+00	Shipper bàn giao đến kho Kho Trung Tâm TP.HCM (HUB) — chờ kho tiếp nhận	6
12	3	2	6	1	\N	2026-12-16 15:11:42.758896+00	Đã tiếp nhận tại kho Kho Trung Tâm TP.HCM (HUB)	6
13	3	2	6	0	\N	2026-12-17 14:45:19.873641+00	Assigned shipper (accepted)	6
14	3	2	2	6	6	2026-12-17 14:45:32.257583+00	Shipper bàn giao đến kho kho2 — chờ kho tiếp nhận	6
15	3	2	2	1	6	2026-12-17 14:46:32.663994+00	Đã tiếp nhận tại kho kho2	6
16	3	2	3	1	2	2026-12-17 14:47:07.958446+00	Đã tiếp nhận tại kho kho3	\N
17	3	2	4	1	3	2026-12-17 14:47:30.622585+00	Đã tiếp nhận tại kho Kho Trung Tâm Hà Nội (HUB)	\N
18	3	2	4	0	\N	2026-12-17 14:54:58.606598+00	Assigned shipper (accepted)	5
19	3	2	2	5	4	2026-12-17 14:55:06.193323+00	Shipper bàn giao đến kho kho2 — chờ kho tiếp nhận	5
20	3	2	2	1	4	2026-12-17 14:55:48.053822+00	Đã tiếp nhận tại kho kho2	5
21	3	2	2	0	\N	2026-12-17 14:56:27.261636+00	Assigned shipper	5
22	3	3	2	5	\N	2026-12-17 14:57:09.548821+00		5
23	3	4	2	5	\N	2026-12-17 14:57:13.401168+00		5
24	4	1	1	0	\N	2026-12-17 15:23:33.031389+00		\N
25	4	2	4	1	1	2026-12-17 15:26:59.560137+00	Đã tiếp nhận tại kho Kho Trung Tâm Hà Nội (HUB)	\N
26	4	2	5	1	4	2026-12-17 15:27:33.999323+00	Đã tiếp nhận tại kho Kho Trung Tâm Đà Nẵng (HUB)	\N
27	4	2	2	1	5	2026-12-17 15:27:40.07429+00	Đã tiếp nhận tại kho kho2	\N
28	5	1	\N	0	\N	2026-12-19 05:21:05.740125+00		\N
29	5	1	\N	0	\N	2026-12-19 06:43:30.028574+00	Assigned shipper (accepted)	9
30	5	2	\N	9	\N	2026-12-19 06:43:37.768079+00		9
31	5	2	7	9	\N	2026-12-19 06:43:42.730745+00	Shipper bàn giao đến kho Bưu cục Cầu Giấy — chờ kho tiếp nhận	9
32	5	2	7	1	\N	2026-12-19 06:44:34.583226+00	Đã tiếp nhận tại kho Bưu cục Cầu Giấy	9
33	5	2	7	0	\N	2026-12-19 06:46:24.056718+00	Assigned shipper (accepted)	10
34	5	2	2	10	7	2026-12-19 06:46:35.499119+00	Shipper bàn giao đến kho kho2 — chờ kho tiếp nhận	10
35	5	2	2	1	7	2026-12-19 06:46:55.656718+00	Đã tiếp nhận tại kho kho2	10
36	5	2	2	0	\N	2026-12-19 06:47:32.234328+00	Assigned shipper (accepted)	10
37	5	3	2	10	\N	2026-12-19 06:47:36.744556+00		10
38	5	4	2	10	\N	2026-12-19 06:47:55.600727+00		10
39	2	2	\N	0	\N	2026-12-19 06:53:08.112437+00	Assigned shipper (accepted)	4
40	2	3	\N	4	\N	2026-12-19 06:53:22.875396+00		4
41	2	4	\N	4	\N	2026-12-19 06:53:26.161117+00		4
42	1	2	\N	0	\N	2026-12-19 06:53:47.14561+00	Assigned shipper (accepted)	7
43	1	3	\N	7	\N	2026-12-19 06:53:49.053555+00		7
44	1	4	\N	7	\N	2026-12-19 06:53:51.471196+00		7
45	4	2	2	0	\N	2026-12-19 06:54:44.382394+00	Assigned shipper (accepted)	8
46	4	3	2	8	\N	2026-12-19 06:54:46.282891+00		8
47	4	4	2	8	\N	2026-12-19 06:54:48.445811+00		8
\.


--
-- Data for Name: shipment_transfer_legs; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.shipment_transfer_legs (leg_id, shipment_id, sequence_no, leg_type, from_warehouse_id, to_warehouse_id, status, shipper_id, completed_at, created_at) FROM stdin;
2	3	1	WAREHOUSE_TRANSFER	6	2	COMPLETED	6	2026-12-17 14:46:32.663994+00	2026-12-16 15:11:42.732211+00
3	3	2	WAREHOUSE_TRANSFER	2	3	COMPLETED	\N	2026-12-17 14:47:07.958446+00	2026-12-17 14:47:07.954858+00
8	3	3	WAREHOUSE_TRANSFER	3	4	COMPLETED	\N	2026-12-17 14:47:30.622585+00	2026-12-17 14:47:30.619371+00
10	3	4	WAREHOUSE_TRANSFER	4	2	COMPLETED	5	2026-12-17 14:55:48.053822+00	2026-12-17 14:47:32.12291+00
12	4	1	WAREHOUSE_TRANSFER	1	4	COMPLETED	\N	2026-12-17 15:26:59.560137+00	2026-12-17 15:26:59.5463+00
17	4	2	WAREHOUSE_TRANSFER	4	5	COMPLETED	\N	2026-12-17 15:27:33.999323+00	2026-12-17 15:27:33.995798+00
18	4	3	WAREHOUSE_TRANSFER	5	2	COMPLETED	\N	2026-12-17 15:27:40.07429+00	2026-12-17 15:27:33.995798+00
19	5	1	WAREHOUSE_TRANSFER	7	2	COMPLETED	10	2026-12-19 06:46:55.656718+00	2026-12-19 06:40:35.800958+00
\.


--
-- Data for Name: warehouse_staff; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.warehouse_staff (warehouse_id, user_id) FROM stdin;
4	14
5	15
6	16
7	17
8	18
9	19
10	20
11	21
12	22
13	23
1	1
1	2
\.


--
-- Data for Name: warehouses; Type: TABLE DATA; Schema: public; Owner: -
--

COPY public.warehouses (warehouse_id, warehouse_name, address, is_drop_off, latitude, longitude, address_note, warehouse_type, region_code, parent_hub_id) FROM stdin;
1	kho1	Ngõ 104 Đại An, Khu đô thị Văn Quán, Phường Hà Đông, Hà Nội, 12123, Việt Nam	t	20.9787842	105.7913021		BRANCH	HN	\N
2	kho2	PTIT Canteen, Ngõ 6 Phố Nguyễn Văn Trỗi, Mộ Lao, Phường Hà Đông, Hà Nội, 12123, Việt Nam	t	20.9813872	105.7866943		BRANCH	HN	\N
3	kho3	Hồ Hoàn Kiếm, Phường Hoàn Kiếm, Hà Nội, 11024, Việt Nam	t	21.0288313	105.8525357		HUB	HN	\N
4	Kho Trung Tâm Hà Nội (HUB)	Số 1 Phạm Hùng, Quận Nam Từ Liêm, Hà Nội	t	21.0285	105.7825	Cổng số 1, khu điều phối miền Bắc	HUB	HN	\N
5	Kho Trung Tâm Đà Nẵng (HUB)	Số 120 Nguyễn Văn Linh, Quận Hải Châu, Đà Nẵng	t	16.0604	108.2156	Khu trung chuyển miền Trung	HUB	DN	\N
6	Kho Trung Tâm TP.HCM (HUB)	Số 250 Cộng Hòa, Quận Tân Bình, TP. Hồ Chí Minh	t	10.8017	106.6476	Cổng kho vận chính miền Nam	HUB	HCM	\N
7	Bưu cục Cầu Giấy	Số 165 Xuân Thủy, Quận Cầu Giấy, Hà Nội	t	21.0368	105.7828	Mặt đường Xuân Thủy	BRANCH	HN	4
8	Bưu cục Thanh Xuân	Số 200 Nguyễn Trãi, Quận Thanh Xuân, Hà Nội	t	20.9952	105.8065	Gần ngã tư Khuất Duy Tiến	BRANCH	HN	4
9	Bưu cục Long Biên	Số 88 Nguyễn Văn Cừ, Quận Long Biên, Hà Nội	t	21.0456	105.8758	Khu vực chân cầu Chương Dương	BRANCH	HN	4
10	Bưu cục Sơn Trà	Số 45 Ngô Quyền, Quận Sơn Trà, Đà Nẵng	t	16.0718	108.2345	Gần cầu Sông Hàn	BRANCH	DN	5
11	Bưu cục Quận 1	Số 75 Lê Lợi, Quận 1, TP. Hồ Chí Minh	t	10.7731	106.7009	Khu trung tâm Quận 1	BRANCH	HCM	6
12	Bưu cục Thủ Đức	Số 180 Võ Văn Ngân, TP. Thủ Đức, TP. Hồ Chí Minh	t	10.8505	106.7652	Gần chợ Thủ Đức	BRANCH	HCM	6
13	Bưu cục Bình Thạnh	Số 112 Điện Biên Phủ, Quận Bình Thạnh, TP. Hồ Chí Minh	t	10.8012	106.7115	Gần vòng xoay Hàng Xanh	BRANCH	HCM	6
\.


--
-- Name: shipment_assignment_offers_offer_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipment_assignment_offers_offer_id_seq', 15, true);


--
-- Name: shipment_idempotency_records_record_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipment_idempotency_records_record_id_seq', 34, true);


--
-- Name: shipment_statuses_status_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipment_statuses_status_id_seq', 7, true);


--
-- Name: shipment_tracking_events_event_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipment_tracking_events_event_id_seq', 47, true);


--
-- Name: shipment_transfer_legs_leg_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipment_transfer_legs_leg_id_seq', 19, true);


--
-- Name: shipments_shipment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.shipments_shipment_id_seq', 5, true);


--
-- Name: warehouses_warehouse_id_seq; Type: SEQUENCE SET; Schema: public; Owner: -
--

SELECT pg_catalog.setval('public.warehouses_warehouse_id_seq', 13, true);


--
-- Name: manager_product_warehouse_schema_migrations manager_product_warehouse_schema_migrations_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.manager_product_warehouse_schema_migrations
    ADD CONSTRAINT manager_product_warehouse_schema_migrations_pkey PRIMARY KEY (version);


--
-- Name: shipment_assignment_offers shipment_assignment_offers_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_assignment_offers
    ADD CONSTRAINT shipment_assignment_offers_pkey PRIMARY KEY (offer_id);


--
-- Name: shipment_idempotency_records shipment_idempotency_records_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_idempotency_records
    ADD CONSTRAINT shipment_idempotency_records_pkey PRIMARY KEY (record_id);


--
-- Name: shipment_statuses shipment_statuses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_statuses
    ADD CONSTRAINT shipment_statuses_pkey PRIMARY KEY (status_id);


--
-- Name: shipment_statuses shipment_statuses_status_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_statuses
    ADD CONSTRAINT shipment_statuses_status_code_key UNIQUE (status_code);


--
-- Name: shipment_tracking_events shipment_tracking_events_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_tracking_events
    ADD CONSTRAINT shipment_tracking_events_pkey PRIMARY KEY (event_id);


--
-- Name: shipment_transfer_legs shipment_transfer_legs_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_transfer_legs
    ADD CONSTRAINT shipment_transfer_legs_pkey PRIMARY KEY (leg_id);


--
-- Name: shipment_operations shipments_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_operations
    ADD CONSTRAINT shipments_pkey PRIMARY KEY (shipment_id);


--
-- Name: shipment_operations shipments_tracking_code_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_operations
    ADD CONSTRAINT shipments_tracking_code_key UNIQUE (tracking_code);


--
-- Name: shipment_idempotency_records uq_shipment_idemp_op_track_key; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.shipment_idempotency_records
    ADD CONSTRAINT uq_shipment_idemp_op_track_key UNIQUE (operation_type, tracking_code, idempotency_key);


--
-- Name: warehouse_staff warehouse_staff_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouse_staff
    ADD CONSTRAINT warehouse_staff_pkey PRIMARY KEY (warehouse_id, user_id);


--
-- Name: warehouses warehouses_pkey; Type: CONSTRAINT; Schema: public; Owner: -
--

ALTER TABLE ONLY public.warehouses
    ADD CONSTRAINT warehouses_pkey PRIMARY KEY (warehouse_id);


--
-- Name: idx_events_assigned_shipper; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_events_assigned_shipper ON public.shipment_tracking_events USING btree (assigned_shipper_id);


--
-- Name: idx_offers_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_offers_shipment ON public.shipment_assignment_offers USING btree (shipment_id, status);


--
-- Name: idx_offers_shipper; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_offers_shipper ON public.shipment_assignment_offers USING btree (shipper_id, status);


--
-- Name: idx_operations_offered_shipper; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_operations_offered_shipper ON public.shipment_operations USING btree (offered_shipper_id);


--
-- Name: idx_operations_pending_receive; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_operations_pending_receive ON public.shipment_operations USING btree (pending_receive_warehouse_id);


--
-- Name: idx_operations_shipper; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_operations_shipper ON public.shipment_operations USING btree (shipper_id, shipment_id);


--
-- Name: idx_shipment_events_shipment_scanned; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipment_events_shipment_scanned ON public.shipment_tracking_events USING btree (shipment_id, scanned_at DESC);


--
-- Name: idx_shipment_idemp_submission; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_shipment_idemp_submission ON public.shipment_idempotency_records USING btree (operation_type, idempotency_key);


--
-- Name: idx_transfer_legs_shipment; Type: INDEX; Schema: public; Owner: -
--

CREATE INDEX idx_transfer_legs_shipment ON public.shipment_transfer_legs USING btree (shipment_id, sequence_no);


--
-- PostgreSQL database dump complete
--

\unrestrict sAzzRmC7wqxdCz3Gayfrrof0GgAxXQU1dqhhgOwjMoy00zBHZMcgaSN5UrENKA1

