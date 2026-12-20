/* extensiona tıklanırsa extensionı aç */
chrome.action.onClicked.addListener(async () => {
  // boyutlar
  const width = 480;
  const height = 300;

  /* window.html i popup olarak aç*/
  await chrome.windows.create({
    url: "window.html",
    type: "popup",
    width,
    height
  });
});