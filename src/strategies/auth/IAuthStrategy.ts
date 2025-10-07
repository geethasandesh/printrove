export interface IAuthStrategy {
  exchangeCode(code: string): Promise<any>;
}
