import * as fs from 'node:fs';
import * as path from 'node:path';
import * as ts from 'typescript';

const Ajv = require('ajv');
const draft7MetaSchema = require('ajv/dist/refs/json-schema-draft-07.json');

interface SchemaProperty {
  type?: string;
  description?: string;
  default?: unknown;
  enum?: Array<string>;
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

const generatorsDir = __dirname;
const sharedGeneratorsDir = path.resolve(__dirname, '../shared/generators');
const pluginRoot = path.resolve(__dirname, '../..');

const findSchemaFiles = (directory: string): Array<string> =>
  fs
    .readdirSync(directory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(directory, entry.name, 'schema.json'))
    .filter((file) => fs.existsSync(file));

const schemaFiles = [...findSchemaFiles(generatorsDir), ...findSchemaFiles(sharedGeneratorsDir)].sort();

const createAjv = (): any => {
  const instance = new Ajv({ allErrors: true, strict: false });

  instance.addMetaSchema(draft7MetaSchema, 'https://json-schema.org/schema');

  return instance;
};

const ajv = createAjv();

const readSchema = (file: string): GeneratorSchema => JSON.parse(fs.readFileSync(file, 'utf8')) as GeneratorSchema;

const resolveModuleFile = (baseDir: string, moduleSpecifier: string): string | undefined => {
  const resolvedPath = path.resolve(baseDir, moduleSpecifier);
  const candidates = [resolvedPath, `${resolvedPath}.ts`, path.join(resolvedPath, 'index.ts')];

  return candidates.find((candidate) => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
};

const findEnumValues = (
  baseDir: string,
  moduleSpecifier: string,
  enumName: string,
  visited: Set<string> = new Set(),
): Array<string> | undefined => {
  const file = resolveModuleFile(baseDir, moduleSpecifier);

  if (!file || visited.has(file)) {
    return undefined;
  }

  visited.add(file);

  const sourceFile = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);

  for (const statement of sourceFile.statements) {
    if (ts.isEnumDeclaration(statement) && statement.name.text === enumName) {
      return statement.members.map((member) => {
        const initializer = member.initializer;

        if (initializer && ts.isStringLiteral(initializer)) {
          return initializer.text;
        }

        throw new Error(`Unsupported enum member in ${file}: ${member.name.getText(sourceFile)}`);
      });
    }

    if (
      ts.isExportDeclaration(statement) &&
      statement.moduleSpecifier &&
      ts.isStringLiteral(statement.moduleSpecifier)
    ) {
      const values = findEnumValues(path.dirname(file), statement.moduleSpecifier.text, enumName, visited);

      if (values) {
        return values;
      }
    }
  }

  return undefined;
};

const resolveReferencedEnum = (
  typeName: string,
  sourceFile: ts.SourceFile,
  declarationFile: string,
): Array<string> | undefined => {
  for (const statement of sourceFile.statements) {
    if (!ts.isImportDeclaration(statement) || !ts.isStringLiteral(statement.moduleSpecifier)) {
      continue;
    }

    const namedBindings = statement.importClause?.namedBindings;

    if (!namedBindings || !ts.isNamedImports(namedBindings)) {
      continue;
    }

    for (const element of namedBindings.elements) {
      const localName = element.name.text;

      if (localName !== typeName) {
        continue;
      }

      const importedName = (element.propertyName ?? element.name).text;

      return findEnumValues(path.dirname(declarationFile), statement.moduleSpecifier.text, importedName);
    }
  }

  return undefined;
};

const collectLiteralTypeValues = (typeNode: ts.TypeNode, sourceFile: ts.SourceFile): Array<string> | undefined => {
  if (ts.isLiteralTypeNode(typeNode) && ts.isStringLiteral(typeNode.literal)) {
    return [typeNode.literal.text];
  }

  if (ts.isUnionTypeNode(typeNode)) {
    const values: Array<string> = [];

    for (const member of typeNode.types) {
      const memberValues = collectLiteralTypeValues(member, sourceFile);

      if (!memberValues) {
        return undefined;
      }

      values.push(...memberValues);
    }

    return values;
  }

  return undefined;
};

const getTypeScriptEnumValues = (
  typeNode: ts.TypeNode | undefined,
  sourceFile: ts.SourceFile,
  declarationFile: string,
): Array<string> | undefined => {
  if (!typeNode) {
    return undefined;
  }

  if (ts.isParenthesizedTypeNode(typeNode)) {
    return getTypeScriptEnumValues(typeNode.type, sourceFile, declarationFile);
  }

  const literalValues = collectLiteralTypeValues(typeNode, sourceFile);

  if (literalValues) {
    return literalValues;
  }

  if (ts.isTypeReferenceNode(typeNode) && ts.isIdentifier(typeNode.typeName)) {
    return resolveReferencedEnum(typeNode.typeName.text, sourceFile, declarationFile);
  }

  return undefined;
};

const compareEnumValues = (actual: Array<string>, expected: Array<string>, message: string): void => {
  expect({
    message,
    values: [...new Set(actual)].sort(),
  }).toEqual({
    message,
    values: [...new Set(expected)].sort(),
  });
};

const getInterfaceMembers = (
  declarationFile: string,
): {
  sourceFile: ts.SourceFile;
  members: Map<string, { optional: boolean; typeNode: ts.TypeNode | undefined }>;
} => {
  const sourceFile = ts.createSourceFile(
    declarationFile,
    fs.readFileSync(declarationFile, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const interfaceDeclaration = sourceFile.statements.find(ts.isInterfaceDeclaration);

  if (!interfaceDeclaration) {
    throw new Error(`Missing interface declaration in ${declarationFile}`);
  }

  const members = new Map<string, { optional: boolean; typeNode: ts.TypeNode | undefined }>();

  for (const member of interfaceDeclaration.members) {
    if (!ts.isPropertySignature(member) || !member.name) {
      throw new Error(`Unexpected non-property member in ${declarationFile}`);
    }

    const propertyName = member.name.getText(sourceFile);

    expect(members.has(propertyName)).toBe(false);
    members.set(propertyName, { optional: Boolean(member.questionToken), typeNode: member.type });
  }

  return { sourceFile, members };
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
    const relativePath = path.relative(pluginRoot, schemaFile);

    describe(relativePath, () => {
      const schema = readSchema(schemaFile);
      const properties = schema.properties ?? {};
      const required = schema.required ?? [];

      it('is a valid JSON schema with consistent metadata', () => {
        expect(schema.$schema).toBe('https://json-schema.org/schema');
        expect(schema.$id?.trim()).toBeTruthy();
        expect(schema.title?.trim()).toBeTruthy();
        expect(schema.description?.trim()).toBeTruthy();
        expect(schema.type).toBe('object');
        expect(schema.additionalProperties).toBe(false);
        expect(schema.properties).toEqual(expect.any(Object));
        expect(ajv.validateSchema(schema)).toBe(true);
        expect(() => createAjv().compile(schema)).not.toThrow();
      });

      it('defines valid properties with accurate defaults', () => {
        for (const [name, property] of Object.entries(properties)) {
          expect(property).toEqual(expect.any(Object));
          expect({ name, description: property.description?.trim() }.description).toBeTruthy();
          expect({ name, type: property.type }.type).toMatch(/^(string|boolean)$/);

          if ('default' in property) {
            expect({ name, default: property.default }.default).not.toBe('');

            const validateDefault = createAjv().compile(property);

            expect({ name, valid: validateDefault(property.default) }).toEqual({ name, valid: true });
          }

          if (property.$default !== undefined) {
            expect({ name, default: property.$default }.default).toEqual(expect.any(Object));
          }
        }
      });

      it('lists only defined, duplicate-free required properties', () => {
        expect(Array.isArray(required)).toBe(true);
        expect(new Set(required).size).toBe(required.length);

        for (const propertyName of required) {
          expect(properties).toHaveProperty(propertyName);
        }
      });

      it('matches schema.d.ts to the schema', () => {
        const declarationFile = path.join(path.dirname(schemaFile), 'schema.d.ts');
        const propertyNames = Object.keys(properties);

        if (!propertyNames.length) {
          expect(fs.existsSync(declarationFile)).toBe(false);

          return;
        }

        expect(fs.existsSync(declarationFile)).toBe(true);

        const { sourceFile, members } = getInterfaceMembers(declarationFile);

        expect([...members.keys()].sort()).toEqual([...propertyNames].sort());

        for (const [name, property] of Object.entries(properties)) {
          const member = members.get(name);

          if (!member || !member.typeNode) {
            throw new Error(`Missing ${name} property in ${declarationFile}`);
          }

          expect({ name, optional: member.optional }).toEqual({ name, optional: !required.includes(name) });

          if (Array.isArray(property.enum)) {
            const actualValues = getTypeScriptEnumValues(member.typeNode, sourceFile, declarationFile);

            if (!actualValues) {
              throw new Error(`Unable to resolve ${name} enum type in ${declarationFile}`);
            }

            compareEnumValues(actualValues, property.enum, `${name} enum values`);
          } else {
            expect({ name, type: member.typeNode.getText(sourceFile) }).toEqual({ name, type: property.type });
          }
        }
      });
    });
  }

  describe('optionless generators', () => {
    it.each([
      'src/generators/code-checks/schema.json',
      'src/generators/dockerfile/schema.json',
      'src/generators/oxlint/schema.json',
    ])('%s accepts no options and rejects unknown ones', (schemaPath) => {
      const schema = readSchema(path.join(pluginRoot, schemaPath));
      const validate = createAjv().compile(schema);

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

  describe('library type options', () => {
    it.each(['src/generators/lib-move/schema.json', 'src/generators/react-lib/schema.json'])(
      '%s accepts valid library types, rejects invalid ones, and allows omitting type',
      (schemaPath) => {
        const schema = readSchema(path.join(pluginRoot, schemaPath));
        const validate = createAjv().compile(schema);

        for (const libraryType of ['features', 'ui', 'data-access', 'utils']) {
          expect(validate({ type: libraryType })).toBe(true);
        }

        expect(validate({})).toBe(true);
        expect(validate({ type: '' })).toBe(false);
        expect(validate({ type: 'unknown-type' })).toBe(false);
      },
    );
  });
});
