import { Customer, Transaction } from '../types/ledger';

const now = Date.now();
const minsAgo = (m: number) => new Date(now - m * 60_000).toISOString();
const daysAgo = (d: number, hour = 11) => {
  const dt = new Date(now - d * 86_400_000);
  dt.setHours(hour, 15, 0, 0);
  return dt.toISOString();
};

export const SEED_CUSTOMERS: Customer[] = [
  {
    id: 'cust-ramesh-gali',
    name: 'Ramesh',
    label: 'Gali wala',
    phone: '9876543210',
    createdAt: daysAgo(15),
  },
  {
    id: 'cust-ramesh-dukaan',
    name: 'Ramesh',
    label: 'Dukaan wala',
    phone: '9820112233',
    createdAt: daysAgo(12),
  },
  {
    id: 'cust-suresh',
    name: 'Suresh',
    label: 'Chai stall',
    phone: '9811445566',
    createdAt: daysAgo(20),
  },
  {
    id: 'cust-anita',
    name: 'Anita',
    label: 'Block B',
    phone: '9899776655',
    createdAt: daysAgo(10),
  },
  {
    id: 'cust-vijay',
    name: 'Vijay',
    label: 'Dairy',
    phone: '9765432109',
    createdAt: daysAgo(8),
  },
  {
    id: 'cust-meena',
    name: 'Meena',
    label: 'Tailor',
    phone: '9910223344',
    createdAt: daysAgo(6),
  },
];

export const SEED_TRANSACTIONS: Transaction[] = [
  {
    id: 'T-0001',
    customerId: 'cust-suresh',
    type: 'credit_sale',
    totalAmount: 1450,
    paidAmount: 200,
    paymentMode: 'Cash',
    items: 'Chai patti, cheeni, doodh',
    timestamp: daysAgo(2, 10),
    transcriptSource: 'System',
  },
  {
    id: 'T-0002',
    customerId: 'cust-ramesh-gali',
    type: 'credit_sale',
    totalAmount: 450,
    paidAmount: 0,
    paymentMode: 'None',
    items: 'Atta, tel, dal',
    timestamp: daysAgo(1, 17),
    transcriptSource: 'System',
  },
  {
    id: 'T-0003',
    customerId: 'cust-ramesh-dukaan',
    type: 'credit_sale',
    totalAmount: 900,
    paidAmount: 300,
    paymentMode: 'UPI',
    items: 'Biscuit cartons, namkeen',
    timestamp: daysAgo(1, 19),
    transcriptSource: 'System',
  },
  {
    id: 'T-0004',
    customerId: 'cust-anita',
    type: 'credit_sale',
    totalAmount: 680,
    paidAmount: 180,
    paymentMode: 'UPI',
    items: 'Rice, detergent, soap',
    timestamp: minsAgo(195),
    transcriptSource: 'System',
  },
  {
    id: 'T-0005',
    customerId: 'cust-vijay',
    type: 'credit_sale',
    totalAmount: 320,
    paidAmount: 0,
    paymentMode: 'None',
    items: 'Paneer, butter',
    timestamp: minsAgo(140),
    transcriptSource: 'System',
  },
  {
    id: 'T-0006',
    customerId: 'cust-ramesh-gali',
    type: 'repayment',
    totalAmount: 0,
    paidAmount: 200,
    paymentMode: 'Cash',
    timestamp: minsAgo(90),
    transcriptSource: 'System',
  },
  {
    id: 'T-0007',
    customerId: 'cust-ramesh-gali',
    type: 'correction',
    totalAmount: 0,
    paidAmount: 300,
    paymentMode: 'Cash',
    linkedTxId: 'T-0006',
    originalAmount: 200,
    newAmount: 300,
    correctionField: 'paidAmount',
    reason: 'Corrected cash received from ₹200 to ₹300',
    timestamp: minsAgo(85),
    transcriptSource: 'System',
  },
  {
    id: 'T-0008',
    customerId: 'cust-meena',
    type: 'credit_sale',
    totalAmount: 240,
    paidAmount: 240,
    paymentMode: 'UPI',
    items: 'Maggi, biscuits',
    timestamp: minsAgo(40),
    transcriptSource: 'System',
  },
];
