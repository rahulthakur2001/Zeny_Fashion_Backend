import Message from '../models/Message.js';
import Subscriber from '../models/Subscriber.js';

export async function sendMessage(req, res) {
  await Message.create(req.body);
  res.status(201).json({ message: 'Thanks for writing. We will reply by email.' });
}

export async function subscribe(req, res) {
  const { email } = req.body;
  await Subscriber.updateOne({ email }, { email }, { upsert: true }); // signing up twice is fine
  res.status(201).json({ message: 'You are on the list.' });
}
