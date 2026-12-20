export interface GetContextQueryDto {
  readonly scope: string;
}

export interface ContextStatusDto {
  readonly status: 'ok';
  readonly service: string;
  readonly scope: string;
  readonly timestamp: string;
}
