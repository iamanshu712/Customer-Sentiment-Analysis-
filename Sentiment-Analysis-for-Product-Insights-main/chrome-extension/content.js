// Listen for messages from popup
chrome.runtime.onMessage.addListener(function(request, sender, sendResponse) {
    if (request.action === "getProductInfo") {
        const productInfo = extractProductInfo();
        sendResponse(productInfo);
    } else if (request.action === "getReviews") {
        // Support async extraction (for pages that load reviews dynamically)
        extractReviews().then(reviews => {
            const productName = extractProductInfo().productName;
            sendResponse({reviews: reviews, productName: productName});
        }).catch(err => {
            console.error('extractReviews error', err);
            sendResponse({reviews: ["No reviews found. Please make sure you're on a product page with customer reviews."], productName: extractProductInfo().productName});
        });
    }
    return true; // Important for async response
});

function extractProductInfo() {
    let productName = "Unknown Product";
    let price = "N/A";
    let rating = "N/A";
    
    // Amazon.com & Amazon.in
    const amazonTitle = document.querySelector('#productTitle, [data-feature-name="title"]');
    const amazonPrice = document.querySelector('.a-price-whole, .a-price.a-text-price.a-size-medium.apexPriceToPay');
    const amazonRating = document.querySelector('[data-hook="rating-out-of-text"], .a-icon-alt');
    
    if (amazonTitle) {
        productName = amazonTitle.textContent.trim();
        if (amazonPrice) price = amazonPrice.textContent.trim();
        if (amazonRating) rating = amazonRating.textContent.trim();
    }
    
    // Flipkart
    const flipkartTitle = document.querySelector('.B_NuCI, h1.yhB1nd');
    const flipkartPrice = document.querySelector('._30jeq3._16Jk6d, ._25b18c ._30jeq3');
    const flipkartRating = document.querySelector('._3LWZlK, div._3LWZlK._138NNC');
    
    if (flipkartTitle) {
        productName = flipkartTitle.textContent.trim();
        if (flipkartPrice) price = flipkartPrice.textContent.trim();
        if (flipkartRating) rating = flipkartRating.textContent.trim();
    }
    
    // Myntra
    const myntraTitle = document.querySelector('.pdp-title, .pdp-name');
    const myntraPrice = document.querySelector('.pdp-price strong, .pdp-discount-container .pdp-price');
    
    if (myntraTitle) {
        productName = myntraTitle.textContent.trim();
        if (myntraPrice) price = myntraPrice.textContent.trim();
    }
    
    // Snapdeal
    const snapdealTitle = document.querySelector('.pdp-e-i-head, h1[itemprop="name"]');
    const snapdealPrice = document.querySelector('.pdp-final-price, .payBlkBig');
    
    if (snapdealTitle) {
        productName = snapdealTitle.textContent.trim();
        if (snapdealPrice) price = snapdealPrice.textContent.trim();
    }
    
    return { 
        productName: productName,
        price: price,
        rating: rating
    };
}

async function extractReviews() {
    let reviews = [];
    // Try to open full reviews section if present
    await clickShowAllReviews();
    // Wait briefly for reviews to load
    await new Promise(r => setTimeout(r, 500));
    
    // Amazon.com reviews
    const amazonReviews = document.querySelectorAll('[data-hook="review-body"], .review-text-content, [data-hook="review-collapsed"], .cr-original-review-content');
    amazonReviews.forEach(review => {
        const text = review.textContent.trim();
        if (text && text.length > 10) {
            reviews.push(text);
        }
    });
    
    // Amazon.in specific selectors
    const amazonINReviews = document.querySelectorAll('.review-text, .review-text-content span, .a-expander-content.reviewText');
    amazonINReviews.forEach(review => {
        const text = review.textContent.trim();
        if (text && text.length > 10 && !reviews.includes(text)) {
            reviews.push(text);
        }
    });
    
    // Flipkart reviews - Updated selectors
    const flipkartReviews = document.querySelectorAll('.t-ZTKy, ._6K-7Co, .qwjRop div:nth-child(2) div div:nth-child(3), [class*="review-text"], ._11pzQk');
    flipkartReviews.forEach(review => {
        const text = review.textContent.trim();
        if (text && text.length > 10 && !reviews.includes(text)) {
            reviews.push(text);
        }
    });
    
    // Myntra reviews
    const myntraReviews = document.querySelectorAll('.user-review-reviewDetail, .review-comment, .detailed-reviews-userReviewDetail');
    myntraReviews.forEach(review => {
        const text = review.textContent.trim();
        if (text && text.length > 10 && !reviews.includes(text)) {
            reviews.push(text);
        }
    });
    
    // Snapdeal reviews
    const snapdealReviews = document.querySelectorAll('.user-review, .reviewcommentreference, .Lght-height');
    snapdealReviews.forEach(review => {
        const text = review.textContent.trim();
        if (text && text.length > 10 && !reviews.includes(text)) {
            reviews.push(text);
        }
    });
    
    // Generic/robust selectors fallback (covers cases where site classes change or reviews load dynamically)
    const genericSelectors = document.querySelectorAll('[id*="review"], [class*="review"], [data-testid*="review"], [itemprop="reviewBody"], [aria-label*="review"], [data-review-id]');
    genericSelectors.forEach(el => {
        const text = el.textContent.trim();
        if (text && text.length > 20 && !reviews.includes(text)) {
            reviews.push(text);
        }
    });

    // As an additional fallback, look for article elements that seem to contain user feedback
    const articleEls = Array.from(document.querySelectorAll('article, [role="article"]'));
    articleEls.forEach(el => {
        const text = el.textContent.trim();
        if (text && text.length > 60 && /review|feedback|customer|helpful/i.test(text) && !reviews.includes(text)) {
            reviews.push(text);
        }
    });

    // Remove duplicates and very short reviews
    reviews = [...new Set(reviews)].filter(review => review.length > 30);
    
    // If no reviews found, add a message
    if (reviews.length === 0) {
        console.log('No reviews found on this page');
        return ["No reviews found. Please make sure you're on a product page with customer reviews."];
    }
    
    console.log(`Found ${reviews.length} reviews`);
    return reviews.slice(0, 20); // Limit to 20 reviews for performance
}

// Helper function to wait for elements to load
function waitForElement(selector, timeout = 5000) {
    return new Promise((resolve) => {
        if (document.querySelector(selector)) {
            return resolve(document.querySelector(selector));
        }

        const observer = new MutationObserver(() => {
            if (document.querySelector(selector)) {
                resolve(document.querySelector(selector));
                observer.disconnect();
            }
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        setTimeout(() => {
            observer.disconnect();
            resolve(null);
        }, timeout);
    });
}

// Click common "show all reviews" / "view all" buttons if present
async function clickShowAllReviews() {
    try {
        const textPatterns = [
            /see all reviews/i,
            /view all reviews/i,
            /all reviews/i,
            /read all reviews/i,
            /view all/i,
            /see all/i,
            /ratings & reviews/i,
            /customer reviews/i
        ];

        const candidates = Array.from(document.querySelectorAll('a, button, div[role="button"]'));
        for (const el of candidates) {
            try {
                const txt = (el.innerText || el.textContent || '').trim();
                if (!txt) continue;
                if (textPatterns.some(rx => rx.test(txt))) {
                    // Only click if visible and not already expanded
                    const rect = el.getBoundingClientRect();
                    if (rect.width > 0 && rect.height > 0) {
                        el.click();
                        // wait a bit for content to load
                        await new Promise(r => setTimeout(r, 800));
                        // optimistic: return after first click
                        return true;
                    }
                }
            } catch (e) { /* ignore */ }
        }

        // Site specific fallback clicks
        // Flipkart - ratings tab button
        const fkTab = document.querySelector('._1YokD2 ._2hMHR4, ._2u0jt9');
        if (fkTab) { fkTab.click(); await new Promise(r => setTimeout(r, 700)); }

        // Myntra - expand reviews or "View More" links
        const myntraViewMore = Array.from(document.querySelectorAll('button, a')).find(a => /view more|view all|show more/i.test(a.innerText || a.textContent || ''));
        if (myntraViewMore) { myntraViewMore.click(); await new Promise(r => setTimeout(r, 700)); }

        return false;
    } catch (err) {
        console.warn('clickShowAllReviews error', err);
        return false;
    }
}

// Log when content script loads
console.log('Customer Sentiment Intelligence System content script loaded on:', window.location.href);
