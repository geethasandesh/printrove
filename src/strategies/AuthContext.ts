import { IAuthStrategy } from "./auth/IAuthStrategy";

export class AuthContext {
  constructor(private strategy: IAuthStrategy) {}

  async exchangeCode(code: string): Promise<any> {
    return this.strategy.exchangeCode(code);
  }
}
