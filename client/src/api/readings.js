import { api } from './client.js';

const PAGE_SIZE = 100; // the API allows at most 100 readings per page

// Every reading between two dates (inclusive). `basePath` is the doctor's patient URL when a
// doctor is looking at a patient. A long period holds more than one page of readings
// (a month is up to 124, a quarter up to 360), so fetch page 1 to learn how many pages there are,
// then fetch the rest at the same time instead of one after another.
export async function fetchAllReadings({ from, to, basePath = '/readings' }) {
  const url = (page) => `${basePath}?from=${from}&to=${to}&page=${page}&limit=${PAGE_SIZE}`;

  const first = await api.get(url(1));
  const remaining = [];
  for (let page = 2; page <= first.totalPages; page += 1) remaining.push(api.get(url(page)));
  const others = await Promise.all(remaining);

  return [...first.data, ...others.flatMap((result) => result.data)];
}
