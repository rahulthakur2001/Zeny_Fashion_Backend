import nodemailer from 'nodemailer';
import { config, isProduction } from '../config/env.js';
import { rupees } from './text.js';

const { smtp, clientUrl } = config;
export const emailReady = Boolean(smtp.host && smtp.user);

const mailer = emailReady
  ? nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.port === 465,
      auth: { user: smtp.user, pass: smtp.pass },
    })
  : null;

// Customer text goes into HTML emails, so turn < and & into harmless characters.
const safe = (text) => String(text ?? '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// Sending mail must never break an order, so problems are only logged.
async function sendEmail(to, subject, html) {
  if (!emailReady) {
    // The whole text is only for your own computer, because it can hold a password link.
    if (isProduction) console.log(`Email not sent, SMTP is not set: ${subject}`);
    else console.log(`\n[email not sent, SMTP is not set]\nTo: ${to}\n${subject}\n${html}\n`);
    return;
  }
  try {
    await mailer.sendMail({ from: smtp.from, to, subject, html: layout(html) });
  } catch (error) {
    console.error(`Email to customer failed (${subject}):`, error.message);
  }
}

const layout = (content) => `
  <div style="background:#F2EBDD;padding:32px 16px;font-family:Arial,sans-serif;color:#14110D">
    <div style="max-width:560px;margin:0 auto">
      <p style="font-size:22px;font-weight:bold;letter-spacing:4px;margin:0 0 24px">ZENVY</p>
      ${content}
    </div>
  </div>`;

const button = (link, label) =>
  `<p><a href="${link}" style="background:#14110D;color:#F2EBDD;padding:12px 20px;text-decoration:none;display:inline-block">${label}</a></p>`;

const orderLink = (order) => `${clientUrl}/order/${order.orderNumber}?key=${order.accessKey}`;

export function sendOrderPlacedEmail(order) {
  const rows = order.items
    .map(
      (item) =>
        `<tr><td style="padding:6px 0">${safe(item.name)}, size ${safe(item.size)} x ${item.qty}</td>
         <td align="right">${rupees(item.price * item.qty)}</td></tr>`,
    )
    .join('');
  const payment =
    order.paymentMethod === 'cod' ? 'Please keep the amount ready in cash or UPI.' : 'Paid online.';

  return sendEmail(
    order.email,
    `Order ${order.orderNumber} is confirmed`,
    `<p>Hi ${safe(order.address.name)}, we have your order and will pack it shortly.</p>
     <table width="100%" style="border-collapse:collapse">${rows}
       <tr><td style="padding-top:12px;border-top:1px solid #CDBFA6"><b>Total</b></td>
       <td align="right" style="padding-top:12px;border-top:1px solid #CDBFA6"><b>${rupees(order.total)}</b></td></tr>
     </table>
     <p>${payment}</p>${button(orderLink(order), 'See your order')}`,
  );
}

export function sendOrderShippedEmail(order) {
  const tracking = order.trackingNumber
    ? `<p>${safe(order.courier || 'Courier')} tracking number: <b>${safe(order.trackingNumber)}</b></p>`
    : '';
  return sendEmail(
    order.email,
    `Order ${order.orderNumber} is on its way`,
    `<p>Hi ${safe(order.address.name)}, your parcel has left our store.</p>${tracking}
     ${button(orderLink(order), 'Track your order')}`,
  );
}

export function sendPasswordResetEmail(user, token) {
  return sendEmail(
    user.email,
    'Reset your Zenvy password',
    `<p>Hi ${safe(user.name)}, use this link in the next 30 minutes to choose a new password.</p>
     ${button(`${clientUrl}/reset-password?token=${token}`, 'Choose a new password')}
     <p>If you did not ask for this, you can ignore this email.</p>`,
  );
}
