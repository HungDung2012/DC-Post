"""Independent Python oracle for VNPay 2.1.0 fixtures; never imports application code.

Input/order/form encoding follow official PHP PAY/IPN samples, retrieved 2026-11-29:
https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html
The published example has no public secret; its fields use our explicit TEST key.
Unicode/punctuation and empty callback cases are local interoperability extensions.
Digests are also checked with Node's crypto over the frozen canonical strings.
"""
from pathlib import Path
import hashlib
import hmac
import json
import subprocess
from urllib.parse import quote_plus

KEY = 'task20-public-fixture-key-not-a-merchant-secret'


def encode(value):
    # PHP urlencode (RFC 1738): Python quote_plus always preserves ~, PHP does not.
    return quote_plus(value, safe='').replace('~', '%7E')


official = {
    'vnp_Amount': '1806000', 'vnp_Command': 'pay', 'vnp_CreateDate': '20210801153333',
    'vnp_CurrCode': 'VND', 'vnp_IpAddr': '127.0.0.1', 'vnp_Locale': 'vn',
    'vnp_OrderInfo': 'Thanh toan don hang :5', 'vnp_OrderType': 'other',
    'vnp_ReturnUrl': 'https://domainmerchant.vn/ReturnUrl', 'vnp_TmnCode': 'DEMOV210',
    'vnp_TxnRef': '5', 'vnp_Version': '2.1.0',
}
cases = [
    ('official-pay-fields-with-test-key', official, False),
    ('utf8-and-form-punctuation', {'vnp_OrderInfo': 'Thanh toán Đơn + % & = / ? ~ * !', 'vnp_TxnRef': 'unicode1'}, False),
    ('empty-option-omitted-on-pay', {'vnp_TxnRef': 'empty1', 'vnp_BankCode': '', 'vnp_Locale': None}, False),
    ('empty-option-included-on-callback', {'vnp_TxnRef': 'empty1', 'vnp_BankTranNo': '', 'vnp_ResponseCode': '00'}, True),
    ('adapter-fixed-payment', {
        'vnp_Amount': '2500000', 'vnp_Command': 'pay', 'vnp_CreateDate': '20261129120000',
        'vnp_CurrCode': 'VND', 'vnp_ExpireDate': '20261129121500', 'vnp_IpAddr': '203.0.113.9',
        'vnp_Locale': 'vn', 'vnp_OrderInfo': 'Thanh toan van don attempt1', 'vnp_OrderType': 'other',
        'vnp_ReturnUrl': 'http://localhost:18080/api/v1/payments/vnpay/return',
        'vnp_TmnCode': 'TEST0001', 'vnp_TxnRef': 'attempt1', 'vnp_Version': '2.1.0',
    }, False),
]
vectors = []
for name, params, callback in cases:
    fields = [(k, v) for k, v in sorted(params.items()) if v is not None and (callback or v != '')]
    canonical = '&'.join(f'{encode(k)}={encode(v)}' for k, v in fields)
    digest = hmac.new(KEY.encode(), canonical.encode(), hashlib.sha512).hexdigest()
    node = subprocess.check_output([
        'node', '-e', "process.stdout.write(require('crypto').createHmac('sha512',process.argv[1]).update(process.argv[2],'utf8').digest('hex'))",
        KEY, canonical], text=True)
    assert digest == node, name
    vectors.append(dict(name=name, callback=callback, params=params, canonical=canonical, signature=digest))

output = Path(__file__).resolve().parents[1] / 'backend/src/test/resources/vnpay/signing-vectors.json'
output.parent.mkdir(parents=True, exist_ok=True)
output.write_text(json.dumps(dict(secret=KEY, vectors=vectors), ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
print(f'Wrote {len(vectors)} fixtures, Python HMAC == Node crypto for each')
