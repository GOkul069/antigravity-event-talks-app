import urllib.request
import xml.etree.ElementTree as ET
import ssl
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        # Request with a User-Agent header to avoid 403 Forbidden
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
        )
        
        # Bypass SSL verification on macOS in case local certificates are missing
        context = ssl._create_unverified_context()
        
        with urllib.request.urlopen(req, context=context, timeout=15) as response:
            xml_data = response.read()
        
        root = ET.fromstring(xml_data)
        
        # XML namespace for Atom
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        entries = []
        for entry in root.findall('atom:entry', ns):
            title = entry.find('atom:title', ns)
            title_text = title.text if title is not None else 'Unknown Date'
            
            updated = entry.find('atom:updated', ns)
            updated_text = updated.text if updated is not None else ''
            
            link = entry.find('atom:link[@rel="alternate"]', ns)
            link_href = link.attrib['href'] if link is not None else ''
            
            content_el = entry.find('atom:content', ns)
            content_html = content_el.text if content_el is not None else ''
            
            entries.append({
                'title': title_text,
                'updated': updated_text,
                'link': link_href,
                'content': content_html
            })
            
        return entries, None
    except Exception as e:
        return [], str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    entries, error = fetch_and_parse_feed()
    if error:
        return jsonify({'error': error, 'entries': []}), 500
    return jsonify({'entries': entries})

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
