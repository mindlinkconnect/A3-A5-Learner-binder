import { Kind } from 'graphql';
/** The JSON scalar every schema shares (Admin's and each app's). */
export const jsonScalar = {
    serialize: (value: any) => value,
    parseValue: (value: any) => value,
    parseLiteral: (ast: any): any => {
        switch (ast.kind) {
            case Kind.STRING:      return ast.value;
            case Kind.BOOLEAN:     return ast.value;
            case Kind.INT:         return parseInt(ast.value, 10);
            case Kind.FLOAT:       return parseFloat(ast.value);
            case Kind.NULL:        return null;
            case Kind.OBJECT: {
                const obj: Record<string, any> = {};
                for (const field of ast.fields) {
                    obj[field.name.value] = jsonScalar.parseLiteral(field.value);
                }
                return obj;
            }
            case Kind.LIST:        return ast.values.map(jsonScalar.parseLiteral);
            default:               return null;
        }
    },
};
