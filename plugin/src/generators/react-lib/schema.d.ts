export interface ReactLibGeneratorSchema {
  app?: string;
  scope?: string;
  type?: 'features' | 'ui' | 'data-access' | 'utils';
  name?: string;
  withComponent?: boolean;
  skipFormat?: boolean;
}
