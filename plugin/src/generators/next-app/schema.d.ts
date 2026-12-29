export interface NextAppGeneratorSchema {
  name: string;
  directory: string;
  withStore?: boolean;
  withFormUtils?: boolean;
  withSentry?: boolean;
  withNuqs?: boolean;
  withApiClient?: boolean;
  withAuth?: boolean;
  withMantine?: boolean;
}
