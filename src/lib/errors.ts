/** An error whose message is safe and useful to show to the person who caused it. */
export class UserError extends Error {
  constructor(
    message: string,
    public code: string = "invalid",
    public status: number = 400,
  ) {
    super(message);
  }
}
