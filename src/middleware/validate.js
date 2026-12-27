// Checks req.body against a zod schema. Unknown fields are dropped, so controllers can trust the body.
export const validate = (schema) => (req, res, next) => {
  req.body = schema.parse(req.body ?? {});
  next();
};
