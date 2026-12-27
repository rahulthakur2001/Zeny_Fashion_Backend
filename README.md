# Zeny_Fashion_Backend

The API of Zenvy Fashion, a men's clothing shop: Express, MongoDB and Razorpay. The website is in its
own repository, [Zeny_Fashion_Frontend](https://github.com/rahulthakur2001/Zeny_Fashion_Frontend).

## Run it on your computer

You need Node 22.9 or newer and MongoDB running on its normal port (27017).

1. `npm install`
2. Copy `.env.example` to `.env`. Fill in `JWT_SECRET`, `REVALIDATE_SECRET`, `ADMIN_EMAIL` and
   `ADMIN_PASSWORD`.
3. `npm run seed` adds the demo products and the admin account. You only need it once.
4. `npm run dev` starts the API on http://localhost:5000

`npm test` checks the rules for prices, stock, payments and logins. It uses a database of its own.

## Where things are

```
src/app.js          puts everything together. Vercel starts this file
src/index.js        starts the API on a normal computer or server
src/models/         what is stored in MongoDB
src/routes/         which address runs which function
src/controllers/    what those functions do
src/validators/     what a form may contain
src/utils/          prices, stock, Razorpay, email, pictures
src/seed/           the demo products
tests/              automatic tests of the important rules
```

## Online

The API is a project on Vercel. Its settings are the lines of `.env.example`, under Settings >
Environment Variables. After changing one of them, deploy again. `PORT`, `ADMIN_EMAIL` and
`ADMIN_PASSWORD` are not needed there.

- `MONGO_URL` is the address of the database at MongoDB Atlas, with the name of the database at the end:
  `mongodb+srv://user:password@cluster.mongodb.net/zenvy-fashion`
- `CLIENT_URL` is the address of the website. Links in emails use it.
- `REVALIDATE_SECRET` must be the same as in the project of the website.
- `vercel.json` makes the API run in Mumbai. The database should be there too.
- Uploaded pictures are in the database, because Vercel does not keep files.
