export interface ExpoAppGeneratorSchema {
  name: string;
  directory: string;
  withStore?: boolean;
  withUiKit?: boolean;
  withFormUtils?: boolean;
  withSentry?: boolean;
  withApiClient?: boolean;
  withAuth?: boolean;
}
