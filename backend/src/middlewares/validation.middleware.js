import Joi from 'joi';
import {ADMIN, MODERATOR, USER} from '../config/constants.js';
import {HttpError} from '../errors.js';

const login = Joi.string().trim().pattern(/^[a-zA-Z0-9][a-zA-Z0-9._-]{2,47}$/).required();
const name = Joi.string().trim().custom((value, helpers) =>
    Array.from(value).length <= 80 && !/[\p{Cc}]/u.test(value) ? value : helpers.error('any.invalid'));
const current = Joi.string().max(1024).required();
const password = Joi.string().custom((value, helpers) =>
    Array.from(value).length >= 15 && Buffer.byteLength(value, 'utf8') <= 72
        ? value : helpers.error('any.invalid')).required();
const title = Joi.string().trim().max(200);
const content = Joi.string().trim().max(10000);
const tags = Joi.array().max(20).items(Joi.string().trim().max(60));
const tagList = Joi.string().max(1250);
const date = Joi.string().isoDate().strict().required();

const schemas = {
    register: Joi.object({login, password, firstName: name.required(), lastName: name.required()}),
    login: Joi.object({login: Joi.string().trim().max(256).required(), password: current}),
    password: Joi.object({oldPassword: current, newPassword: password}),
    updateUser: Joi.object({firstName: name, lastName: name}).min(1),
    changeRoles: Joi.object({
        role: Joi.string().uppercase().valid(USER, MODERATOR, ADMIN).required(),
        user: Joi.string().max(256).required()
    }),
    createPost: Joi.object({title: title.required(), content: content.required(), tags}),
    updatePost: Joi.object({title, content, tags: tags.min(1)}).min(1),
    addComment: Joi.object({message: Joi.string().trim().max(2000).required()}),
    tags: Joi.object({
        values: Joi.alternatives().try(tagList, Joi.array().items(tagList).max(20)).required()
    }).custom((value, helpers) => {
        const list = [value.values].flat().flatMap(item => item.split(',')).map(item => item.trim());
        return list.length <= 20 && list.every(item => item && item.length <= 60) ?
            value : helpers.error('any.invalid');
    }),
    dateFormat: Joi.object({dateFrom: date, dateTo: date}).custom((value, helpers) =>
        Date.parse(value.dateFrom) <= Date.parse(value.dateTo) ? value : helpers.error('any.invalid'))
};

function message(schema, field) {
    if (schema === 'login') return 'Enter your login and password.';
    if (field === 'firstName' || field === 'lastName') return 'Enter first and last names of 1 to 80 characters each.';
    if (field === 'login') return 'Use 3 to 48 letters, digits, dots, underscores or hyphens. Start with a letter or digit.';
    if (field === 'password' || field === 'newPassword') return 'Use at least 15 characters and no more than 72 UTF-8 bytes.';
    if (field === 'oldPassword') return 'Enter your current password.';
    return 'Check the required fields and try again.';
}

export default function validate(schemaName, target = 'body') {
    const schema = schemas[schemaName].required();
    return (req, res, next) => {
        const {error, value} = schema.validate(req[target], {allowUnknown: false});
        if (error) throw new HttpError(400, message(schemaName, error.details[0].path[0]));
        // Express 5 exposes req.query as a getter. Query validators preserve the input strings.
        if (target !== 'query') req[target] = value;
        next();
    };
}
