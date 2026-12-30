import { BaseGeneratorType } from '../../enums';

export interface AuthGeneratorSchema {
  directory: string;
  type: BaseGeneratorType;
  skipFormat?: boolean;
}
