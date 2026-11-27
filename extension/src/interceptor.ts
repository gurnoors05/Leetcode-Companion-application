// Runs in the page (MAIN world) on leetcode.com problem pages: watches LeetCode's own requests to learn the
// question, the code you submit, and the verdict, then tells the content script (main.tsx) to show a popup.

const questionCache: Record<string, any> = {};
// Code of a Submit waiting for its verdict, by question id. Runs never land here, so their results are ignored.
const submissionCache: Record<string, { code: string; lang: string }> = {};

// Details come in pieces (page data, several GraphQL responses): merge them instead of keeping the last one
const rememberQuestion = (q: any) => {
  if (q?.questionId) questionCache[q.questionId] = { ...questionCache[q.questionId], ...q };
};

const processGraphQLResponse = (data: any) => rememberQuestion(data?.data?.question);

const rememberSubmission = (body: unknown) => {
  try {
    const parsed = typeof body === 'string' ? JSON.parse(body) : null;
    if (parsed?.question_id && parsed?.typed_code) {
      submissionCache[parsed.question_id] = { code: parsed.typed_code, lang: parsed.lang || 'unknown' };
    }
  } catch {
    // not a JSON submit body
  }
};

const originalFetch = window.fetch;

// The same question lookup LeetCode's pages make; used when the page data didn't include the title, number or difficulty
const QUESTION_QUERY = `query lcCompanionQuestion($titleSlug: String!) {
  question(titleSlug: $titleSlug) { questionId questionFrontendId title titleSlug difficulty topicTags { name } }
}`;

async function completeQuestion(questionId: string) {
  const cached = questionCache[questionId] ?? {};
  if (cached.title && cached.titleSlug && cached.questionFrontendId && cached.difficulty) return cached;
  const titleSlug = cached.titleSlug || location.pathname.split('/')[2];
  try {
    const res = await originalFetch('/graphql/', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: QUESTION_QUERY, variables: { titleSlug } }),
    });
    const q = (await res.json())?.data?.question;
    if (q && String(q.questionId) === String(questionId)) rememberQuestion(q);
  } catch {
    // offline or blocked: the popup falls back to what it has
  }
  return questionCache[questionId] ?? { titleSlug };
}

async function processCheckResponse(data: any) {
  if (data?.state !== 'SUCCESS' || data.status_msg === 'Pending' || data.status_msg === 'Compiling') return;
  const questionId = String(data.question_id);
  const submitted = submissionCache[questionId];
  if (!submitted) return; // a Run, or a verdict we already handled
  delete submissionCache[questionId]; // one popup per Submit

  const accepted = data.status_msg === 'Accepted' || data.status_code === 10;
  console.log(`LC Companion: submission ${accepted ? 'accepted' : `failed (${data.status_msg})`}`);
  window.postMessage({
    type: accepted ? 'LC_COMPANION_ACCEPTED' : 'LC_COMPANION_FAILED',
    payload: { question: await completeQuestion(questionId), submission: data, code: submitted.code, lang: submitted.lang },
  }, '*');
}

// --- fetch ---
window.fetch = async function (...args) {
  const url = args[0] instanceof Request ? args[0].url : String(args[0]);
  const options = args[1] || {};
  if (url.includes('/submit/')) rememberSubmission(options.body);

  const response = await originalFetch.apply(this, args);
  const clone = response.clone();

  if (url.includes('/graphql') && typeof options.body === 'string') {
    try {
      if (JSON.parse(options.body).operationName === 'questionDetail') clone.json().then(processGraphQLResponse).catch(() => {});
    } catch {
      // not JSON
    }
  } else if (url.includes('/check')) {
    clone.json().then(processCheckResponse).catch(() => {});
  }
  return response;
};

// --- XMLHttpRequest ---
const OriginalXHR = window.XMLHttpRequest;
(window as any).XMLHttpRequest = function () {
  const xhr = new OriginalXHR();
  let url = '';
  let requestBody: string | null = null;

  const originalOpen = xhr.open;
  xhr.open = function (...args: any[]) {
    url = String(args[1]);
    return (originalOpen as any).apply(this, args);
  };

  const originalSend = xhr.send;
  xhr.send = function (body) {
    if (typeof body === 'string') requestBody = body;
    if (url.includes('/submit/')) rememberSubmission(requestBody);
    xhr.addEventListener('load', () => {
      try {
        if (url.includes('/graphql') && requestBody && JSON.parse(requestBody).operationName === 'questionDetail') {
          processGraphQLResponse(JSON.parse(xhr.responseText));
        } else if (url.includes('/check')) {
          processCheckResponse(JSON.parse(xhr.responseText));
        }
      } catch {
        // not JSON
      }
    });
    return originalSend.apply(this, [body]);
  };
  return xhr;
};

// Question details embedded in the page on first load
window.addEventListener('load', () => {
  try {
    const nextData = document.getElementById('__NEXT_DATA__');
    const queries = nextData?.textContent ? JSON.parse(nextData.textContent)?.props?.pageProps?.dehydratedState?.queries ?? [] : [];
    for (const q of queries) rememberQuestion(q?.state?.data?.question);
  } catch (e) {
    console.error('LC Companion: Error parsing NEXT_DATA', e);
  }
});
