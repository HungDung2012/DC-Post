"""Independent stdlib querydr PIPE HMAC oracle; public fixture key only."""
import hashlib, hmac, json
from pathlib import Path
KEY = 'query-fixture-public-key'
ORDER = 'ResponseId Command ResponseCode Message TmnCode TxnRef Amount BankCode PayDate TransactionNo TransactionType TransactionStatus OrderInfo PromotionCode PromotionAmount'.split()
base = dict(zip(ORDER, ['response1','querydr','00','Successful','TESTCODE','PAY123','1000000','NCB','20261129103000','123456','01','00','Query PAY123','','']))
vectors = {}
for name, changes in {'success':{}, 'pending':{'TransactionStatus':'01'}, 'notfound':{'ResponseCode':'91'}, 'processing':{'ResponseCode':'94'}, 'wrongref':{'TxnRef':'OTHER'}, 'wrongmerchant':{'TmnCode':'OTHER123'}, 'wrongcommand':{'Command':'refund'}, 'fractional':{'Amount':'1000001'}, 'wrongdate':{'PayDate':'20260230103000'}, 'refundtype':{'TransactionType':'02'}}.items():
    fields = base | changes
    canonical = '|'.join(fields[k] for k in ORDER)
    vectors[name] = {'vnp_'+k:v for k,v in fields.items()}
    vectors[name]['vnp_SecureHash'] = hmac.new(KEY.encode(), canonical.encode(), hashlib.sha512).hexdigest()
path = Path(__file__).resolve().parents[1] / 'backend/src/test/resources/vnpay/query-vectors.json'
path.write_text(json.dumps(vectors, indent=2)+'\n', encoding='utf-8')
