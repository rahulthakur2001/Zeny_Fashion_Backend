// Runs the real API against a separate test database: npm test
// Razorpay is replaced by a stand-in, everything else is the real code.
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { after, before, test } from 'node:test';

const TEST_DB = 'mongodb://127.0.0.1:27017/zenvy-fashion-test';
Object.assign(process.env, {
  MONGO_URL: TEST_DB,
  JWT_SECRET: 'test-secret',
  REVALIDATE_SECRET: '',
  RAZORPAY_KEY_ID: 'rzp_test_key',
  RAZORPAY_KEY_SECRET: 'razorpay-secret',
  RAZORPAY_WEBHOOK_SECRET: 'webhook-secret',
  SMTP_HOST: '',
});

const { default: RazorpayApi } = await import('razorpay/dist/api.js');
let razorpayCount = 0;
RazorpayApi.prototype.post = async ({ data }) => ({
  id: `order_test_${++razorpayCount}`,
  amount: data.amount,
  currency: data.currency,
});

const { default: mongoose } = await import('mongoose');
const { default: sharp } = await import('sharp');
const { app } = await import('../src/app.js');
const { default: Category } = await import('../src/models/Category.js');
const { default: Coupon } = await import('../src/models/Coupon.js');
const { default: Order } = await import('../src/models/Order.js');
const { default: Product } = await import('../src/models/Product.js');
const { default: Settings } = await import('../src/models/Settings.js');
const { default: User } = await import('../src/models/User.js');

let server;
let baseUrl;
let tee;

before(async () => {
  console.log = () => {}; // emails are printed when SMTP is not set, keep the test output short
  await mongoose.connect(TEST_DB);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const category = await Category.create({ name: 'Tees', slug: 'tees' });
  tee = await Product.create({
    name: 'Boxy Tee',
    slug: 'boxy-tee',
    category: category._id,
    price: 1000,
    mrp: 1500,
    colour: { name: 'Bone', family: 'White' },
    sizes: [
      { size: 'M', stock: 20 },
      { size: 'L', stock: 1 },
    ],
    images: [{ url: '/garments/tee.webp' }],
  });
  await Coupon.create({ code: 'TEN', type: 'percent', value: 10, minOrder: 1000 });
  await Settings.create({ freeShippingFirstOrder: false }); // it has its own test below
  await User.create({
    name: 'Admin',
    email: 'admin@test.dev',
    password: 'admin-password',
    role: 'admin',
  });

  server = app.listen(0);
  baseUrl = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
  server.close();
});

// A small browser: remembers its login cookie between calls.
function visitor() {
  let cookie = '';
  return async (method, path, body) => {
    const isUpload = body instanceof FormData;
    const response = await fetch(baseUrl + path, {
      method,
      headers: isUpload ? { cookie } : { 'Content-Type': 'application/json', cookie },
      body: isUpload ? body : body && JSON.stringify(body),
    });
    const newCookie = response.headers.get('set-cookie');
    if (newCookie) cookie = newCookie.split(';')[0];
    return { status: response.status, data: await response.json() };
  };
}

const address = {
  name: 'Test Buyer',
  phone: '+91 98765 43210',
  line1: '1 Test Street',
  city: 'Pune',
  state: 'Maharashtra',
  pincode: '411001',
};
const orderBody = (extra = {}) => ({
  items: [{ product: String(tee._id), size: 'M', qty: 1 }],
  email: 'buyer@test.dev',
  address,
  paymentMethod: 'cod',
  ...extra,
});
const stockOf = async (size) =>
  (await Product.findById(tee._id)).sizes.find((s) => s.size === size).stock;
const setStock = (size, stock) =>
  Product.updateOne({ _id: tee._id, 'sizes.size': size }, { $set: { 'sizes.$.stock': stock } });
const sign = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');

// What Razorpay sends to the shop after a payment.
function sendWebhook(payment) {
  const body = JSON.stringify({
    event: 'payment.captured',
    payload: { payment: { entity: payment } },
  });
  return fetch(`${baseUrl}/payments/webhook`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-razorpay-signature': sign('webhook-secret', body),
    },
    body,
  });
}

async function loggedInAdmin() {
  const admin = visitor();
  await admin('POST', '/auth/login', { email: 'admin@test.dev', password: 'admin-password' });
  return admin;
}

// Changes these settings and leaves the others as they are.
async function saveSettings(changes) {
  const admin = await loggedInAdmin();
  const { settings } = (await admin('GET', '/admin/settings')).data;
  const saved = await admin('PUT', '/admin/settings', { ...settings, ...changes });
  assert.equal(saved.status, 200);
}

test('register, log out, log in', async () => {
  const call = visitor();
  const created = await call('POST', '/auth/register', {
    name: 'Asha',
    email: 'Asha@Test.dev',
    password: 'long-password',
  });
  assert.equal(created.status, 201);
  assert.equal(created.data.user.email, 'asha@test.dev');
  assert.equal(created.data.user.password, undefined);

  await call('POST', '/auth/logout');
  assert.equal((await call('GET', '/auth/me')).data.user, null);
  assert.equal(
    (await call('POST', '/auth/login', { email: 'asha@test.dev', password: 'wrong' })).status,
    401,
  );
  assert.equal(
    (await call('POST', '/auth/login', { email: 'asha@test.dev', password: 'long-password' }))
      .status,
    200,
  );
});

test('nobody can register as admin or log in with a query object', async () => {
  const call = visitor();
  const { data } = await call('POST', '/auth/register', {
    name: 'Sly',
    email: 'sly@test.dev',
    password: 'long-password',
    role: 'admin',
  });
  assert.equal(data.user.role, 'customer');
  assert.equal((await call('GET', '/admin/dashboard')).status, 403);
  assert.equal((await visitor()('GET', '/admin/orders')).status, 401);
  assert.equal(
    (await visitor()('POST', '/auth/login', { email: { $gt: '' }, password: { $gt: '' } })).status,
    400,
  );
});

test('prices come from the database, not from the browser', async () => {
  const { data } = await visitor()('POST', '/bag/check', {
    items: [{ product: String(tee._id), size: 'M', qty: 2, price: 1 }],
    couponCode: 'ten',
  });
  assert.equal(data.subtotal, 2000);
  assert.equal(data.discount, 200);
  assert.equal(data.shippingFee, 0); // 1800 is above the free shipping limit
  assert.equal(data.total, 1800);
});

test('cash order takes stock, cancelling twice returns it once', async () => {
  const guest = visitor();
  const before = await stockOf('M');
  const { status, data } = await guest('POST', '/orders', orderBody());
  assert.equal(status, 201);
  assert.equal(await stockOf('M'), before - 1);

  const { orderNumber, key } = data.order;
  assert.equal(
    (await guest('GET', `/orders/${orderNumber}`)).status,
    404,
    'closed without the key',
  );
  const opened = await guest('GET', `/orders/${orderNumber}?key=${key}`);
  assert.equal(opened.data.order.total, 1079);
  assert.equal(opened.data.order.address.phone, '9876543210');
  assert.equal(opened.data.order.accessKey, undefined);

  await Promise.all([
    guest('POST', `/orders/${orderNumber}/cancel?key=${key}`),
    guest('POST', `/orders/${orderNumber}/cancel?key=${key}`),
  ]);
  assert.equal(await stockOf('M'), before);
});

test('two people cannot buy the same last piece', async () => {
  const lastPiece = orderBody({ items: [{ product: String(tee._id), size: 'L', qty: 1 }] });
  const results = await Promise.all(
    [1, 2, 3, 4].map(() => visitor()('POST', '/orders', lastPiece)),
  );
  const statuses = results.map((result) => result.status).sort();
  assert.deepEqual(statuses, [201, 409, 409, 409]);
  assert.equal(await stockOf('L'), 0);
});

test('online order: fake payment refused, real one confirmed exactly once', async () => {
  const call = visitor();
  const before = await stockOf('M');
  const { data } = await call(
    'POST',
    '/orders',
    orderBody({ paymentMethod: 'razorpay', couponCode: 'TEN' }),
  );
  assert.equal(data.payment.amount, (1000 - 100 + 79) * 100);
  assert.equal(await stockOf('M'), before, 'stock is not touched before payment');

  const orderId = data.payment.orderId;
  const fake = {
    razorpay_order_id: orderId,
    razorpay_payment_id: 'pay_1',
    razorpay_signature: 'nonsense',
  };
  assert.equal((await call('POST', '/payments/verify', fake)).status, 400);

  const real = { ...fake, razorpay_signature: sign('razorpay-secret', `${orderId}|pay_1`) };
  const payment = { id: 'pay_1', order_id: orderId };
  const [verified, hook] = await Promise.all([
    call('POST', '/payments/verify', real),
    sendWebhook(payment),
    sendWebhook(payment),
  ]);
  assert.equal(verified.status, 200);
  assert.equal(hook.status, 200);

  const order = await Order.findOne({ razorpayOrderId: orderId });
  assert.equal(order.paymentStatus, 'paid');
  assert.equal(order.status, 'placed');
  assert.equal(await stockOf('M'), before - 1, 'stock taken once');
  assert.equal((await Coupon.findOne({ code: 'TEN' })).usedCount, 1, 'coupon counted once');
});

test('a coupon for the first order works once per email and mobile number', async () => {
  await Coupon.create({ code: 'HELLO', type: 'flat', value: 100, firstOrderOnly: true });
  const orderAs = (email, phone) =>
    visitor()(
      'POST',
      '/orders',
      orderBody({ email, address: { ...address, phone }, couponCode: 'HELLO' }),
    );

  const first = await orderAs('new@test.dev', '9000000001');
  assert.equal(first.status, 201);
  assert.equal(first.data.order.total, 1000 - 100 + 79);
  assert.equal((await orderAs('new@test.dev', '9000000002')).status, 400, 'same email');
  assert.equal((await orderAs('else@test.dev', '9000000001')).status, 400, 'same mobile number');

  // A cancelled order does not use up the code.
  const { orderNumber, key } = first.data.order;
  await visitor()('POST', `/orders/${orderNumber}/cancel?key=${key}`);
  assert.equal((await orderAs('new@test.dev', '9000000001')).status, 201);
});

test('the owner switches free shipping on and off', async () => {
  const shippingFees = async () => {
    const fees = [1, 2].map(async (qty) => {
      const items = [{ product: String(tee._id), size: 'M', qty }];
      return (await visitor()('POST', '/bag/check', { items })).data.shippingFee;
    });
    return Promise.all(fees); // for an order of 1000 and one of 2000
  };
  assert.deepEqual(await shippingFees(), [79, 0], 'free from 1499');

  await saveSettings({ freeShippingByAmount: false });
  assert.deepEqual(await shippingFees(), [79, 79], 'free for nobody');

  await saveSettings({ freeShippingForAll: true });
  assert.deepEqual(await shippingFees(), [0, 0], 'free for everybody');

  await saveSettings({ freeShippingForAll: false, freeShippingByAmount: true });
  assert.deepEqual(await shippingFees(), [79, 0], 'the amounts were kept');
});

test('a first order ships free, once per email and mobile number', async () => {
  // On from the start, also in a shop whose settings are older than this switch.
  await Settings.updateOne({}, { $unset: { freeShippingFirstOrder: 1 } });
  await setStock('M', 20);
  const checkBag = async (customer, call = visitor()) =>
    (await call('POST', '/bag/check', { items: orderBody().items, ...customer })).data;
  const orderAs = async (email, phone) =>
    (await visitor()('POST', '/orders', orderBody({ email, address: { ...address, phone } }))).data
      .order;

  // Until we know who is ordering, we believe that it is a first order.
  assert.equal((await checkBag({})).firstOrderFree, true);
  assert.equal((await checkBag({ email: 'priya@te', phone: '91' })).total, 1000, 'half typed');
  assert.equal((await checkBag({ email: 'priya@test.dev' })).total, 1000);
  assert.equal((await orderAs('priya@test.dev', '9111111111')).total, 1000);

  // The checkout has to show the same total that is charged afterwards.
  const known = [
    { email: 'Priya@Test.dev', phone: '9222222222' },
    { email: 'someone@test.dev', phone: '+91 91111 11111' },
  ];
  for (const customer of known) {
    const bag = await checkBag(customer);
    assert.equal(bag.total, 1079);
    assert.match(bag.shippingNote, /already have an order/);
    assert.equal((await orderAs(customer.email, customer.phone)).total, 1079);
  }

  const loggedIn = visitor();
  await loggedIn('POST', '/auth/register', {
    name: 'Priya',
    ...known[0],
    password: 'long-password',
  });
  assert.equal((await checkBag({}, loggedIn)).total, 1079, 'recognised by the login');

  // What is typed at the checkout counts, not the login.
  const friend = { email: 'friend@test.dev', phone: '9444444444' };
  assert.equal((await checkBag(friend, loggedIn)).total, 1000);

  // An online order that was never paid does not count.
  const unpaid = orderBody({
    email: friend.email,
    address: { ...address, phone: friend.phone },
    paymentMethod: 'razorpay',
  });
  assert.equal((await visitor()('POST', '/orders', unpaid)).status, 201);
  assert.equal((await checkBag(friend)).total, 1000);

  // A cancelled order does not count.
  const { orderNumber, key } = await orderAs('kavya@test.dev', '9333333333');
  assert.equal((await checkBag({ email: 'kavya@test.dev' })).total, 1079);
  await visitor()('POST', `/orders/${orderNumber}/cancel?key=${key}`);
  assert.equal((await checkBag({ email: 'kavya@test.dev' })).total, 1000);

  await saveSettings({ freeShippingFirstOrder: false });
  assert.equal((await checkBag({})).total, 1079, 'switched off');
});

test('nobody pays another total than the one on the order button', async () => {
  const before = await stockOf('M');
  const order = (changes) => visitor()('POST', '/orders', orderBody(changes));

  assert.equal((await order({ total: 1000 })).status, 409, 'shipping was not on the button');
  assert.equal(
    (await order({ total: 979, couponCode: 'ENDED' })).status,
    409,
    'the coupon has ended',
  );
  assert.equal(await stockOf('M'), before);

  // The button already showed the total without the coupon.
  assert.equal((await order({ total: 1079, couponCode: 'ENDED' })).status, 201);
});

test('a cash order that is sent again after a lost answer is placed once', async () => {
  const before = await stockOf('M');
  const body = orderBody({ requestId: 'random-text-from-the-browser' });
  const first = await visitor()('POST', '/orders', body);
  // The first try counts as an order by now, so the button can show another total.
  const again = await visitor()('POST', '/orders', { ...body, total: 1 });
  assert.equal(again.data.order.orderNumber, first.data.order.orderNumber);
  assert.equal(await stockOf('M'), before - 1);

  const stranger = await visitor()('POST', '/orders', { ...body, email: 'stranger@test.dev' });
  assert.equal(stranger.status, 409, 'nobody else gets the key of this order');

  // After it was cancelled, the same bag can be ordered again.
  const { orderNumber, key } = first.data.order;
  await visitor()('POST', `/orders/${orderNumber}/cancel?key=${key}`);
  const next = await visitor()('POST', '/orders', body);
  assert.equal(next.status, 201);
  assert.notEqual(next.data.order.orderNumber, orderNumber);
});

test('a payment that was not made in the shop changes no order', async () => {
  const { data } = await visitor()('POST', '/orders', orderBody());
  assert.equal((await sendWebhook({ id: 'pay_qr', order_id: null })).status, 200);
  const order = await Order.findOne({ orderNumber: data.order.orderNumber });
  assert.equal(order.paymentStatus, 'pending');
});

test('paid after the last piece was sold: stock is taken once the owner has restocked', async () => {
  const items = ['M', 'L'].map((size) => ({ product: String(tee._id), size, qty: 1 }));
  await setStock('L', 1);
  const { data } = await visitor()(
    'POST',
    '/orders',
    orderBody({ items, paymentMethod: 'razorpay' }),
  );
  await setStock('L', 0);
  await sendWebhook({ id: 'pay_2', order_id: data.payment.orderId });

  const admin = await loggedInAdmin();
  const path = `/admin/orders/${data.order.orderNumber}`;
  const before = await stockOf('M');
  assert.match((await admin('GET', path)).data.order.needsAttention, /sold out/);
  assert.equal((await admin('PATCH', path, { clearAttention: true })).status, 409, 'not restocked');

  await setStock('L', 1);
  const cleared = await admin('PATCH', path, { clearAttention: true });
  assert.equal(cleared.data.order.needsAttention, '');
  assert.equal(await stockOf('M'), before - 1);
  assert.equal(await stockOf('L'), 0);
});

test('a cancelled order gives its coupon back', async () => {
  await Coupon.create({ code: 'ONCE', type: 'flat', value: 50, usageLimit: 1 });
  const order = () => visitor()('POST', '/orders', orderBody({ couponCode: 'ONCE' }));

  const { orderNumber, key } = (await order()).data.order;
  assert.equal((await order()).status, 400, 'used up');
  await visitor()('POST', `/orders/${orderNumber}/cancel?key=${key}`);
  assert.equal((await order()).status, 201);
});

test('searches understand what people really type', async () => {
  const found = await visitor()('GET', '/products?q=boxy%20tees%20for%20men');
  assert.equal(found.data.total, 1);
  const admin = await loggedInAdmin();
  const orders = await admin('GET', `/admin/orders?q=${encodeURIComponent('+91 98765 43210')}`);
  assert.ok(orders.data.total > 0);
});

test('webhook with a wrong signature is refused', async () => {
  const response = await fetch(`${baseUrl}/payments/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-razorpay-signature': 'nope' },
    body: '{}',
  });
  assert.equal(response.status, 400);
});

test('admin moves an order along and closes it for good', async () => {
  const admin = await loggedInAdmin();
  const before = await stockOf('M');
  const { data } = await visitor()('POST', '/orders', orderBody());
  const path = `/admin/orders/${data.order.orderNumber}`;

  assert.equal(
    (await admin('PATCH', path, { status: 'shipped', courier: 'Delhivery', trackingNumber: 'D1' }))
      .data.order.status,
    'shipped',
  );
  const delivered = await admin('PATCH', path, { status: 'delivered' });
  assert.equal(delivered.data.order.paymentStatus, 'paid', 'cash is paid at the door');
  const corrected = await admin('PATCH', path, { status: 'shipped' });
  assert.equal(corrected.data.order.paymentStatus, 'pending', 'it was not delivered after all');
  await admin('PATCH', path, { status: 'delivered' });

  const returned = await admin('PATCH', path, { status: 'returned', note: 'Too small' });
  assert.equal(returned.data.order.paymentStatus, 'refund_due');
  assert.equal(await stockOf('M'), before);
  assert.equal((await admin('PATCH', path, { status: 'placed' })).status, 400);
  assert.equal(
    (await admin('PATCH', path, { markRefunded: true })).data.order.paymentStatus,
    'refunded',
  );
});

test('admin creates, edits and deletes a product', async () => {
  const admin = await loggedInAdmin();
  const body = {
    name: 'Oxford Shirt',
    category: String(tee.category),
    price: 1899,
    colour: { name: 'Sky' },
    sizes: [{ size: 'M', stock: 3 }],
    images: [{ url: '/uploads/a.webp' }],
  };
  const created = await admin('POST', '/admin/products', body);
  assert.equal(created.status, 201);
  assert.equal(created.data.product.slug, 'oxford-shirt-sky');

  const id = created.data.product._id;
  assert.equal(
    (await admin('PUT', `/admin/products/${id}`, { ...body, price: 1599 })).data.product.price,
    1599,
  );
  assert.equal(
    (
      await admin('POST', '/admin/products', {
        ...body,
        images: [{ url: 'https://evil.example/a.png' }],
      })
    ).status,
    400,
  );
  assert.equal((await admin('DELETE', `/admin/products/${id}`)).status, 200);
  assert.equal((await visitor()('GET', '/products/oxford-shirt-sky')).status, 404);
});

test('an uploaded picture is made smaller and opens again', async () => {
  const admin = await loggedInAdmin();
  const upload = (content) => {
    const form = new FormData();
    form.append('images', new Blob([content], { type: 'image/jpeg' }), 'photo.jpg');
    return admin('POST', '/admin/upload', form);
  };
  const photo = sharp({ create: { width: 3000, height: 2000, channels: 3, background: 'red' } });
  const { status, data } = await upload(await photo.jpeg().toBuffer());
  assert.equal(status, 201);

  const [{ url, width, height }] = data.pictures;
  assert.deepEqual([width, height], [1600, 1067]);

  const picture = await fetch(new URL(url, baseUrl));
  assert.equal(picture.headers.get('content-type'), 'image/webp');
  assert.match(picture.headers.get('cache-control'), /immutable/);
  assert.equal((await sharp(await picture.arrayBuffer()).metadata()).width, 1600);

  assert.equal((await fetch(new URL('/uploads/unknown.webp', baseUrl))).status, 404);
  assert.equal((await upload('this is not a picture')).status, 400);
});

test('no cache on the way may keep answers of the API', async () => {
  const answer = await fetch(`${baseUrl}/auth/me`);
  assert.equal(answer.headers.get('cache-control'), 'no-store');
});

test('catalogue filters and search', async () => {
  const call = visitor();
  const total = async (query) => (await call('GET', `/products?${query}`)).data.total;
  assert.equal(await total('category=tees'), 1);
  assert.equal(await total('category=nothing'), 0);
  assert.equal(await total('q=boxy%20tees'), 1);
  assert.equal(await total('q=(('), 0);
  assert.equal(await total('colour=White&size=M&minPrice=500&maxPrice=1200'), 1);
  assert.equal(await total('size=L'), 0, 'sold out sizes are not matched');
  assert.equal(await total('only=sale'), 1);
});

test('reviews wait for approval, then change the rating', async () => {
  const call = visitor();
  await call('POST', '/auth/register', {
    name: 'Ravi',
    email: 'ravi@test.dev',
    password: 'long-password',
  });
  const review = { product: String(tee._id), rating: 4, comment: 'Good weight.' };
  assert.equal((await call('POST', '/reviews', review)).status, 201);
  assert.equal((await call('POST', '/reviews', review)).status, 409);
  assert.equal((await call('GET', `/reviews/${tee._id}`)).data.reviews.length, 0);

  const admin = await loggedInAdmin();
  const [waiting] = (await admin('GET', '/admin/reviews?show=waiting')).data.reviews;
  await admin('PATCH', `/admin/reviews/${waiting._id}`, { isApproved: true });
  assert.equal((await Product.findById(tee._id)).ratingAverage, 4);
});

test('forgotten password: the link works once and old logins stop working', async () => {
  const call = visitor();
  await call('POST', '/auth/register', {
    name: 'Meera',
    email: 'meera@test.dev',
    password: 'old-password',
  });

  const token = 'a'.repeat(64);
  await User.updateOne(
    { email: 'meera@test.dev' },
    {
      resetTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
      resetTokenExpires: new Date(Date.now() + 60000),
    },
  );
  await new Promise((resolve) => setTimeout(resolve, 2100)); // login times are stored in whole seconds

  assert.equal(
    (await visitor()('POST', '/auth/reset-password', { token, password: 'new-password' })).status,
    200,
  );
  assert.equal(
    (await visitor()('POST', '/auth/reset-password', { token, password: 'again-again' })).status,
    400,
  );
  assert.equal((await call('GET', '/auth/me')).data.user, null, 'the old login is gone');
  assert.equal(
    (await visitor()('POST', '/auth/login', { email: 'meera@test.dev', password: 'new-password' }))
      .status,
    200,
  );
});
