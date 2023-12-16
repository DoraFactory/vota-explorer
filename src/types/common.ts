export interface Key {
  "@type": string;
  key: string;
}

export enum LoadingStatus {
  UNLOADED,
  LOADING,
  LOADED,
}

export interface Pagination {
  next_key?: string;
  total?: string;
}

export class PageRequest {
  key?: string;
  limit: number;
  offset?: number;
  count_total: boolean;
  reverse?: boolean;
  flag?: boolean | undefined;
  constructor() {
    this.limit = 20;
    this.count_total = true;
  }
  toQueryString() {
    const query = [];
    if (this.key) {
      if (this.flag === true) {
        query.push(`key=${this.key}`);
      } else {
        query.push(`pagination.key=${this.key}`);
      }
    }
    if (this.limit) {
      if (this.flag === true) {
        query.push(`limit=${this.limit}`);
      } else {
        query.push(`pagination.limit=${this.limit}`);
      }
    }
    if (this.offset) {
      if (this.flag === true) {
        query.push(`offset=${this.offset}`);
      } else {
        query.push(`pagination.offset=${this.offset}`);
      }
    }
    if (this.count_total) {
      if (this.flag === true) {
        query.push(`count_total=${this.count_total}`);
      } else {
        query.push(`pagination.count_total=${this.count_total}`);
      }
    }
    if (this.reverse) {
      if (this.flag === true) {
        query.push(`reverse=${this.reverse}`);
      } else {
        query.push(`pagination.reverse=${this.reverse}`);
      }
    }
    return query.join("&");
  }
  setPage(page: number) {
    if (page >= 1) this.offset = (page - 1) * this.limit;
  }
  setFlag(flag: boolean) {
    this.flag = flag;
  }
}

export interface PaginatedResponse {
  pagination: Pagination;
}

export class Response<T> {
  [key: string]: T;
}

export interface Coin {
  amount: string;
  denom: string;
}

export interface CoinWithPrice extends Coin {
  value?: number;
  price?: number;
  change24h?: number;
}

export interface UptimeStatus {
  height: number;
  filled: boolean;
  signed: boolean;
}
