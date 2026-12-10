import { api } from './client.js';

const PAGE_SIZE = 100; // the API allows at most 100 readings per page

// Every reading between two dates (inclusive). A month can hold up to 124 readings (31 days x 4),
// which is more than one page, so keep asking for pages until we have them all.
export async function fetchAllReadings({ from, to }) {
  const all = [];
  let page = 1;
  let totalPages = 1;

  do {
    const result = await api.get(`/readings?from=${from}&to=${to}&page=${page}&limit=${PAGE_SIZE}`);
    all.push(...result.data);
    totalPages = result.totalPages;
    page += 1;
  } while (page <= totalPages);

  return all;
}
