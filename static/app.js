document.addEventListener('DOMContentLoaded', () => {
    // State
    let rawEntries = [];
    let parsedUpdates = [];
    let currentFilter = 'all';
    let searchQuery = '';

    // DOM Elements
    const refreshBtn = document.getElementById('refreshBtn');
    const spinnerIcon = document.getElementById('spinnerIcon');
    const searchInput = document.getElementById('searchInput');
    const clearSearch = document.getElementById('clearSearch');
    const loadingSkeleton = document.getElementById('loadingSkeleton');
    const emptyState = document.getElementById('emptyState');
    const updatesTimeline = document.getElementById('updatesTimeline');
    const statusMessage = document.getElementById('statusMessage');
    const statusText = document.getElementById('statusText');
    const filterButtons = document.querySelectorAll('.filter-btn');
    const backToTop = document.getElementById('backToTop');
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');

    // Init
    fetchUpdates();

    // Event Listeners
    refreshBtn.addEventListener('click', fetchUpdates);
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearch.style.display = searchQuery ? 'block' : 'none';
        renderFeed();
    });

    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearch.style.display = 'none';
        searchInput.focus();
        renderFeed();
    });

    filterButtons.forEach(btn => {
        btn.addEventListener('click', (e) => {
            filterButtons.forEach(b => b.classList.remove('active'));
            const target = e.currentTarget;
            target.classList.add('active');
            currentFilter = target.getAttribute('data-type');
            renderFeed();
        });
    });

    // Back to top scroll listener
    window.addEventListener('scroll', () => {
        if (window.scrollY > 300) {
            backToTop.classList.add('show');
        } else {
            backToTop.classList.remove('show');
        }
    });

    backToTop.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // Fetch Release Notes from backend
    async function fetchUpdates() {
        showLoading(true);
        hideStatus();
        
        try {
            const response = await fetch('/api/updates');
            if (!response.ok) {
                throw new Error(`Server returned status ${response.status}`);
            }
            const data = await response.json();
            
            rawEntries = data.entries || [];
            processEntries();
            updateStats();
            renderFeed();
        } catch (error) {
            console.error('Error fetching updates:', error);
            showStatus(`Error loading updates: ${error.message}. Please try again.`, 'error');
            updatesTimeline.innerHTML = '';
            emptyState.style.display = 'block';
        } finally {
            showLoading(false);
        }
    }

    // Process raw XML feed entries into structured updates
    function processEntries() {
        parsedUpdates = [];
        
        rawEntries.forEach((entry, entryIndex) => {
            const dateStr = entry.title || 'Unknown Date';
            const link = entry.link || '';
            const htmlContent = entry.content || '';
            
            // Create a temp element to parse html string
            const tempDiv = document.createElement('div');
            tempDiv.innerHTML = htmlContent;
            
            // Ensure all links open in new tab
            tempDiv.querySelectorAll('a').forEach(a => {
                a.setAttribute('target', '_blank');
                a.setAttribute('rel', 'noopener noreferrer');
            });
            
            let currentItem = null;
            let currentHtmlElements = [];
            
            // Iterate child nodes of the entry content
            Array.from(tempDiv.childNodes).forEach(node => {
                if (node.nodeType === Node.ELEMENT_NODE && node.tagName === 'H3') {
                    // Save the previous section if exists
                    if (currentItem) {
                        currentItem.contentHtml = currentHtmlElements.map(el => el.outerHTML || el.textContent).join('');
                        currentItem.contentText = currentHtmlElements.map(el => el.textContent).join(' ').trim();
                        parsedUpdates.push(currentItem);
                    }
                    
                    // Start a new section
                    const typeText = node.textContent.trim();
                    currentItem = {
                        id: `update-${entryIndex}-${parsedUpdates.length}`,
                        date: dateStr,
                        link: link,
                        type: typeText,
                        typeClass: normalizeType(typeText),
                        contentHtml: '',
                        contentText: ''
                    };
                    currentHtmlElements = [];
                } else {
                    // Accumulate content elements for the current type section
                    if (currentItem) {
                        currentHtmlElements.push(node);
                    } else if (node.textContent.trim() !== '') {
                        // In case there is content before the first H3 tag, group it under "Announcement"
                        currentItem = {
                            id: `update-${entryIndex}-${parsedUpdates.length}`,
                            date: dateStr,
                            link: link,
                            type: 'Announcement',
                            typeClass: 'announcement',
                            contentHtml: '',
                            contentText: ''
                        };
                        currentHtmlElements.push(node);
                    }
                }
            });
            
            // Save last section
            if (currentItem) {
                currentItem.contentHtml = currentHtmlElements.map(el => el.outerHTML || el.textContent).join('');
                currentItem.contentText = currentHtmlElements.map(el => el.textContent).join(' ').trim();
                parsedUpdates.push(currentItem);
            }
        });
    }

    // Normalize type labels for CSS classes and filtering
    function normalizeType(type) {
        const t = type.toLowerCase();
        if (t.includes('feature')) return 'feature';
        if (t.includes('change')) return 'change';
        if (t.includes('issue')) return 'issue';
        if (t.includes('breaking')) return 'breaking';
        if (t.includes('announcement')) return 'announcement';
        return 'general';
    }

    // Update the counter badges on the filter buttons
    function updateStats() {
        const counts = {
            all: parsedUpdates.length,
            feature: 0,
            change: 0,
            issue: 0,
            breaking: 0,
            announcement: 0,
            general: 0
        };
        
        parsedUpdates.forEach(update => {
            const cls = update.typeClass;
            if (counts.hasOwnProperty(cls)) {
                counts[cls]++;
            } else {
                counts.general++;
            }
        });
        
        document.getElementById('count-all').textContent = counts.all;
        document.getElementById('count-feature').textContent = counts.feature;
        document.getElementById('count-change').textContent = counts.change;
        document.getElementById('count-issue').textContent = counts.issue;
        document.getElementById('count-breaking').textContent = counts.breaking;
        document.getElementById('count-announcement').textContent = counts.announcement + counts.general;
    }

    // Filter and Render updates feed
    function renderFeed() {
        // Filter updates
        const filtered = parsedUpdates.filter(update => {
            const matchesFilter = (currentFilter === 'all') || (update.typeClass === currentFilter);
            const matchesSearch = !searchQuery || 
                                 update.date.toLowerCase().includes(searchQuery) ||
                                 update.type.toLowerCase().includes(searchQuery) ||
                                 update.contentText.toLowerCase().includes(searchQuery);
            return matchesFilter && matchesSearch;
        });

        if (filtered.length === 0) {
            updatesTimeline.innerHTML = '';
            emptyState.style.display = 'block';
            return;
        }

        emptyState.style.display = 'none';

        // Group filtered updates by Date
        const grouped = {};
        filtered.forEach(update => {
            if (!grouped[update.date]) {
                grouped[update.date] = {
                    date: update.date,
                    link: update.link,
                    items: []
                };
            }
            grouped[update.date].items.push(update);
        });

        // Generate feed HTML
        let html = '';
        Object.values(grouped).forEach(group => {
            const dateAnchor = group.date.replace(/[^a-zA-Z0-9]/g, '_');
            const dateLink = `${group.link.split('#')[0]}#${dateAnchor}`;
            
            html += `
                <div class="date-group">
                    <h2 class="date-title">
                        ${group.date}
                        <a href="${dateLink}" target="_blank" rel="noopener noreferrer" class="date-title-link" title="Open official GCP Release Notes for this date">
                            <i class="fa-solid fa-square-arrow-up-right"></i>
                        </a>
                    </h2>
                    <div class="cards-container">
            `;

            group.items.forEach(item => {
                const badgeClass = `badge-${item.typeClass}`;
                html += `
                    <div class="update-card" id="${item.id}">
                        <div class="card-header">
                            <span class="badge ${badgeClass}">${item.type}</span>
                            <span class="card-date">${item.date}</span>
                        </div>
                        <div class="card-body">
                            ${item.contentHtml}
                        </div>
                        <div class="card-footer">
                            <button class="action-btn action-btn-link" onclick="copyUpdateLink('${dateLink}', '${item.id}')" title="Copy link to this update">
                                <i class="fa-solid fa-link"></i>
                            </button>
                            <button class="action-btn action-btn-tweet" onclick="tweetUpdate('${item.date}', '${item.type}', ${JSON.stringify(item.contentText).replace(/"/g, '&quot;')}, '${dateLink}')" title="Tweet about this update">
                                <i class="fa-brands fa-x-twitter"></i>
                            </button>
                        </div>
                    </div>
                `;
            });

            html += `
                    </div>
                </div>
            `;
        });

        updatesTimeline.innerHTML = html;
    }

    // Show or hide loading skeleton and refresh spinner
    function showLoading(isLoading) {
        if (isLoading) {
            spinnerIcon.classList.add('spinning');
            refreshBtn.disabled = true;
            loadingSkeleton.style.display = 'grid';
            updatesTimeline.style.display = 'none';
            emptyState.style.display = 'none';
        } else {
            spinnerIcon.classList.remove('spinning');
            refreshBtn.disabled = false;
            loadingSkeleton.style.display = 'none';
            updatesTimeline.style.display = 'flex';
        }
    }

    // Show custom status banners (info, errors)
    function showStatus(text, type = 'info') {
        statusText.textContent = text;
        statusMessage.style.display = 'flex';
        if (type === 'error') {
            statusMessage.style.background = 'rgba(239, 68, 68, 0.1)';
            statusMessage.style.borderColor = 'rgba(239, 68, 68, 0.2)';
            statusMessage.style.color = '#fca5a5';
        } else {
            statusMessage.style.background = 'rgba(26, 115, 232, 0.1)';
            statusMessage.style.borderColor = 'rgba(26, 115, 232, 0.2)';
            statusMessage.style.color = '#93c5fd';
        }
    }

    function hideStatus() {
        statusMessage.style.display = 'none';
    }

    // Expose global sharing helper functions
    window.tweetUpdate = function(date, type, text, link) {
        // Clean text (remove extra spaces and markdown-like chars)
        let cleanedText = text.replace(/\s+/g, ' ').trim();
        
        // Truncate text to fit in Tweet (max 280 chars total including link, hashtags, formatting)
        // Formatting: "BigQuery Update [Date] - [Type]: [Text] #BigQuery #GoogleCloud"
        const prefix = `BigQuery Update (${date}) - [${type}]: `;
        const suffix = `\n\n#BigQuery #GoogleCloud #DataAnalytics`;
        const linkLen = 23; // Twitter URL shortener defaults to 23 chars
        
        const availableLength = 280 - prefix.length - suffix.length - linkLen - 5;
        
        if (cleanedText.length > availableLength) {
            cleanedText = cleanedText.substring(0, availableLength - 3) + '...';
        }
        
        const tweetText = `${prefix}"${cleanedText}"${suffix}`;
        const tweetUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(link)}`;
        
        window.open(tweetUrl, '_blank', 'noopener,noreferrer');
    };

    window.copyUpdateLink = function(link, id) {
        const fullLink = `${window.location.origin}${window.location.pathname}?id=${id}`;
        
        navigator.clipboard.writeText(fullLink).then(() => {
            showToast('Link copied to clipboard!');
            highlightCard(id);
        }).catch(err => {
            console.error('Failed to copy link:', err);
            // Fallback: Copy the GCP documentation link
            navigator.clipboard.writeText(link).then(() => {
                showToast('Copied direct GCP docs link!');
            });
        });
    };

    // Helper to show modern toast notification
    function showToast(message) {
        toastMessage.textContent = message;
        toast.classList.add('show');
        setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    // Highlight card if linked directly via query params
    function highlightCard(id) {
        const card = document.getElementById(id);
        if (card) {
            card.style.borderColor = 'var(--primary)';
            card.style.boxShadow = '0 0 20px rgba(26, 115, 232, 0.4)';
            setTimeout(() => {
                card.style.borderColor = 'var(--border-hover)';
                card.style.boxShadow = '';
            }, 3000);
        }
    }

    // Handle initial direct scroll/highlight from query param URL
    setTimeout(() => {
        const urlParams = new URLSearchParams(window.location.search);
        const targetId = urlParams.get('id');
        if (targetId) {
            const card = document.getElementById(targetId);
            if (card) {
                card.scrollIntoView({ behavior: 'smooth', block: 'center' });
                highlightCard(targetId);
            }
        }
    }, 1000);
});
