import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';

const Ajv = require('ajv');
const draft7MetaSchema = require('ajv/dist/refs/json-schema-draft-07.json');
const addFormats = require('ajv-formats');

type SchemaLiteral = string | number;

interface SchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: Array<SchemaLiteral>;
  $default?: unknown;
  [key: string]: unknown;
}

interface GeneratorSchema {
  $schema?: string;
  $id?: string;
  title?: string;
  description?: string;
  type?: string;
  properties?: Record<string, SchemaProperty>;
  required?: Array<string>;
  additionalProperties?: boolean;
  [key: string]: unknown;
}

const pluginRoot = path.resolve(__dirname, '../..');
const schemaDirectories = [__dirname, path.resolve(__dirname, '../shared/generators')];
const schemaFiles = schemaDirectories
  .flatMap((directory) =>
    fs
      .readdirSync(directory, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(directory, entry.name, 'schema.json')),
  )
  .filter((file) => fs.existsSync(file))
  .sort();

const createAjv = (): any => {
  const instance = new Ajv({ allErrors: true, strict: false });

  instance.addMetaSchema(draft7MetaSchema, 'https://json-schema.org/schema');
  addFormats(instance);

  return instance;
};

const ajv = createAjv();
const uriReferenceValidator = createAjv().compile({ type: 'string', format: 'uri-reference' });
const readSchema = (file: string): GeneratorSchema => JSON.parse(fs.readFileSync(file, 'utf8')) as GeneratorSchema;

const declarationFiles = schemaFiles
  .map((schemaFile) => path.join(path.dirname(schemaFile), 'schema.d.ts'))
  .filter((file) => fs.existsSync(file));
const program = ts.createProgram(declarationFiles, {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  skipLibCheck: true,
  strict: true,
});
const checker = program.getTypeChecker();

const getInterfaceMembers = (declarationFile: string): Map<string, { optional: boolean; type: ts.Type }> => {
  const sourceFile = program.getSourceFile(declarationFile);

  if (!sourceFile) {
    throw new Error(`Unable to load ${declarationFile}`);
  }

  const interfaceDeclaration = sourceFile.statements.find(ts.isInterfaceDeclaration);

  if (!interfaceDeclaration) {
    throw new Error(`Missing interface declaration in ${declarationFile}`);
  }

  const members = new Map<string, { optional: boolean; type: ts.Type }>();

  for (const member of interfaceDeclaration.members) {
    if (!ts.isPropertySignature(member) || !member.name) {
      throw new Error(`Unexpected non-property member in ${declarationFile}`);
    }

    members.set(member.name.getText(sourceFile), {
      optional: Boolean(member.questionToken),
      type: checker.getTypeAtLocation(member),
    });
  }

  return members;
};

const getLiteralValues = (type: ts.Type): Array<SchemaLiteral> => {
  const nonNullableType = checker.getNonNullableType(type);
  const types = nonNullableType.isUnion() ? nonNullableType.types : [nonNullableType];

  return types.flatMap((memberType) => {
    if (memberType.isStringLiteral() || memberType.isNumberLiteral()) {
      return [memberType.value];
    }

    const literalValue = (memberType as ts.LiteralType).value;

    return typeof literalValue === 'string' || typeof literalValue === 'number' ? [literalValue] : [];
  });
};

const assertMatchingMemberType = (name: string, property: SchemaProperty, type: ts.Type): void => {
  if (Array.isArray(property.enum)) {
    expect({ name, values: [...new Set(getLiteralValues(type))].sort() }).toEqual({
      name,
      values: [...new Set(property.enum)].sort(),
    });

    return;
  }

  const expectedType = property.type === 'integer' ? 'number' : property.type;
  const actualType = checker.typeToString(checker.getNonNullableType(type));

  expect({ name, type: actualType }).toEqual({ name, type: expectedType });
};

const assertSchemaDefaults = (properties: Record<string, SchemaProperty>): void => {
  for (const [name, property] of Object.entries(properties)) {
    expect({ name, description: property.description?.trim() }.description).toBeTruthy();

    if ('default' in property) {
      expect({ name, default: property.default }.default).not.toBe('');

      const validateDefault = createAjv().compile(property);

      expect({ name, valid: validateDefault(property.default) }).toEqual({ name, valid: true });
    }

    if (property.$default !== undefined) {
      expect({ name, default: property.$default }.default).toEqual(expect.any(Object));
    }
  }
};

const assertInterfaceMatchesSchema = (schema: GeneratorSchema, declarationFile: string): void => {
  const properties = schema.properties ?? {};
  const required = schema.required ?? [];
  const propertyNames = Object.keys(properties);

  if (!propertyNames.length) {
    expect(fs.existsSync(declarationFile)).toBe(false);

    return;
  }

  expect(fs.existsSync(declarationFile)).toBe(true);

  const members = getInterfaceMembers(declarationFile);

  expect([...members.keys()].sort()).toEqual([...propertyNames].sort());

  for (const [name, property] of Object.entries(properties)) {
    const member = members.get(name);

    if (!member) {
      throw new Error(`Missing ${name} property in ${declarationFile}`);
    }

    expect({ name, optional: member.optional }).toEqual({ name, optional: !required.includes(name) });
    assertMatchingMemberType(name, property, member.type);
  }
};

describe('generator schemas', () => {
  it('finds all generator schemas', () => {
    expect(schemaFiles.length).toBeGreaterThan(0);
  });

  it('references existing schema files from generators.json', () => {
    const generatorsJson = JSON.parse(fs.readFileSync(path.join(pluginRoot, 'generators.json'), 'utf8')) as {
      generators: Record<string, { schema: string }>;
    };

    for (const generator of Object.values(generatorsJson.generators)) {
      const schemaPath = path.resolve(pluginRoot, generator.schema);

      expect(fs.existsSync(schemaPath)).toBe(true);
      expect(schemaFiles).toContain(schemaPath);
    }
  });

  for (const schemaFile of schemaFiles) {
    describe(path.relative(pluginRoot, schemaFile), () => {
      const schema = readSchema(schemaFile);
      const properties = schema.properties ?? {};
      const required = schema.required ?? [];

      it('is a valid JSON schema with consistent metadata', () => {
        expect(schema.$schema).toBe('https://json-schema.org/schema');
        expect(schema.$id?.trim()).toBeTruthy();
        expect(uriReferenceValidator(schema.$id)).toBe(true);
        expect(schema.title?.trim()).toBeTruthy();
        expect(schema.description?.trim()).toBeTruthy();
        expect(schema.type).toBe('object');
        expect(schema.additionalProperties).toBe(false);
        expect(schema.properties).toEqual(expect.any(Object));
        expect(ajv.validateSchema(schema)).toBe(true);
        expect(() => createAjv().compile(schema)).not.toThrow();
      });

      it('defines valid properties with accurate defaults', () => {
        assertSchemaDefaults(properties);
      });

      it('lists only defined, duplicate-free required properties', () => {
        expect(Array.isArray(required)).toBe(true);
        expect(new Set(required).size).toBe(required.length);

        for (const propertyName of required) {
          expect(properties).toHaveProperty(propertyName);
        }
      });

      it('matches schema.d.ts to the schema', () => {
        assertInterfaceMatchesSchema(schema, path.join(path.dirname(schemaFile), 'schema.d.ts'));
      });
    });
  }

  describe('optionless generators', () => {
    it.each([
      'src/generators/code-checks/schema.json',
      'src/generators/dockerfile/schema.json',
      'src/generators/oxlint/schema.json',
    ])('%s accepts no options and rejects unknown ones', (schemaPath) => {
      const validate = createAjv().compile(readSchema(path.join(pluginRoot, schemaPath)));

      expect(validate({})).toBe(true);
      expect(validate({ name: 'unexpected' })).toBe(false);
    });
  });

  describe('application-type options', () => {
    it.each(['src/shared/generators/auth/schema.json', 'src/shared/generators/store/schema.json'])(
      '%s accepts supported app types and rejects missing or invalid ones',
      (schemaPath) => {
        const schema = readSchema(path.join(pluginRoot, schemaPath));
        const typeProperty = schemaPath.includes('/auth/') ? 'type' : 'baseGeneratorType';
        const validate = createAjv().compile(schema);

        for (const appType of ['expo-app', 'next-app']) {
          expect(validate({ directory: 'mobile', [typeProperty]: appType })).toBe(true);
        }

        expect(validate({ directory: 'mobile' })).toBe(false);
        expect(validate({ directory: 'mobile', [typeProperty]: 'unknown-app' })).toBe(false);
      },
    );
  });

  describe('required string options', () => {
    it.each([
      ['react-component name', 'src/generators/react-component/schema.json', { name: '' }, { name: 'MyComponent' }],
      [
        'react-lib name',
        'src/generators/react-lib/schema.json',
        { name: '', type: 'ui' },
        { name: 'mylib', type: 'ui' },
      ],
      [
        'entity-api name',
        'src/generators/entity-api/schema.json',
        { name: '', baseEndpoint: '/users' },
        { name: 'user', baseEndpoint: '/users' },
      ],
      [
        'entity-api baseEndpoint',
        'src/generators/entity-api/schema.json',
        { name: 'user', baseEndpoint: '' },
        { name: 'user', baseEndpoint: '/users' },
      ],
    ])('%s rejects an empty string and accepts a valid value', (_, schemaPath, invalidOptions, validOptions) => {
      const validate = createAjv().compile(readSchema(path.join(pluginRoot, schemaPath)));

      expect(validate(invalidOptions)).toBe(false);
      expect(validate(validOptions)).toBe(true);
    });

    it('sentry directory is optional, rejects an empty string and accepts a valid value', () => {
      const validate = createAjv().compile(readSchema(path.join(pluginRoot, 'src/generators/sentry/schema.json')));

      expect(validate({})).toBe(true);
      expect(validate({ directory: '' })).toBe(false);
      expect(validate({ directory: 'apps/mobile' })).toBe(true);
    });
  });

  describe('optional path options', () => {
    it.each([
      [
        'react-component libPath',
        'src/generators/react-component/schema.json',
        { name: 'MyComponent' },
        'libPath',
        'libs/shared/ui/src',
      ],
      ['form libPath', 'src/generators/form/schema.json', { name: 'user' }, 'libPath', 'libs/shared/ui/src'],
      [
        'form formUtilsLibPath',
        'src/generators/form/schema.json',
        { name: 'user' },
        'formUtilsLibPath',
        'libs/shared/utils/form/src',
      ],
      ['form formUtilsApp', 'src/generators/form/schema.json', { name: 'user' }, 'formUtilsApp', 'shared'],
      [
        'entity-api apiLibPath',
        'src/generators/entity-api/schema.json',
        { name: 'user', baseEndpoint: '/users' },
        'apiLibPath',
        'libs/mobile/shared/data-access/api/src',
      ],
      [
        'entity-api apiClientLibPath',
        'src/generators/entity-api/schema.json',
        { name: 'user', baseEndpoint: '/users' },
        'apiClientLibPath',
        'libs/mobile/shared/data-access/api-client/src',
      ],
      [
        'entity-api storeLibPath',
        'src/generators/entity-api/schema.json',
        { name: 'user', baseEndpoint: '/users' },
        'storeLibPath',
        'libs/mobile/shared/data-access/store/src',
      ],
    ])(
      '%s is optional, rejects an empty string and accepts a valid value',
      (_, schemaPath, baseOptions, propertyName, validValue) => {
        const validate = createAjv().compile(readSchema(path.join(pluginRoot, schemaPath)));

        expect(validate(baseOptions)).toBe(true);
        expect(validate({ ...baseOptions, [propertyName]: '' })).toBe(false);
        expect(validate({ ...baseOptions, [propertyName]: validValue })).toBe(true);
      },
    );
  });

  describe('library type options', () => {
    it('react-lib requires name and type and accepts valid library types', () => {
      const validate = createAjv().compile(readSchema(path.join(pluginRoot, 'src/generators/react-lib/schema.json')));

      for (const libraryType of ['features', 'ui', 'data-access', 'utils']) {
        expect(validate({ name: 'mylib', type: libraryType })).toBe(true);
      }

      expect(validate({ name: 'mylib' })).toBe(false);
      expect(validate({ type: 'ui' })).toBe(false);
      expect(validate({ name: 'mylib', type: '' })).toBe(false);
      expect(validate({ name: 'mylib', type: 'unknown-type' })).toBe(false);
    });

    it('lib-move requires type and accepts valid library types', () => {
      const validate = createAjv().compile(readSchema(path.join(pluginRoot, 'src/generators/lib-move/schema.json')));

      for (const libraryType of ['features', 'ui', 'data-access', 'utils']) {
        expect(validate({ type: libraryType })).toBe(true);
      }

      expect(validate({})).toBe(false);
      expect(validate({ type: '' })).toBe(false);
      expect(validate({ type: 'unknown-type' })).toBe(false);
    });
  });
});
