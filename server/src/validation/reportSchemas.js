const { z } = require('zod');
const { parseOrThrow } = require('./authSchemas');
const { dateField } = require('./readingSchemas');

// ?date=YYYY-MM-DD is optional (the route defaults to today). It must be a real date and,
// like a reading, not in the future.
const reportQuerySchema = z.object({
  date: dateField.optional(),
});

const parseReportQuery = (query) => parseOrThrow(reportQuerySchema, query);

module.exports = { parseReportQuery };
