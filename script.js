// SampleData assumed already loaded in sampleData.js

let orderItemId = 0;
let allTotals = [];

const categorySelect = document.getElementById('categorySelect');
const itemSelect = document.getElementById('itemSelect');
const addItemBtn = document.getElementById('addItemBtn');
const clearItemsBtn = document.getElementById('clearItemsBtn');
const orderBody = document.getElementById('orderBody');
const grandTotalEl = document.getElementById('grandTotal');

const submitOrderBtn = document.getElementById('submitOrderBtn');
const orderModal = document.getElementById('orderModal');
const customerModal = document.getElementById('customerModal');
const successModal = document.getElementById('successModal');
const closeButtons = document.querySelectorAll('.modal .close');

const orderSummary = document.getElementById('orderSummary');
const proceedCustomerBtn = document.getElementById('proceedCustomerBtn');
const confirmCustomerBtn = document.getElementById('confirmCustomerBtn');

// Populate categories
sampleData.forEach((cat) => {
	const opt = document.createElement('option');
	opt.value = cat.id;
	opt.textContent = cat.name;
	categorySelect.appendChild(opt);
});

let currentItems = [];
categorySelect.addEventListener('change', () => {
	const catId = parseInt(categorySelect.value);
	const cat = sampleData.find((c) => c.id === catId);
	currentItems = cat ? cat.items : [];
	itemSelect.innerHTML = `<option value="">-- Select Item --</option>`;
	currentItems.forEach((it) => {
		const opt = document.createElement('option');
		opt.value = it.id;
		opt.textContent = `${it.name} - ₱${it.customer_price_per_unit}`;
		itemSelect.appendChild(opt);
	});
});

// Add item row
addItemBtn.addEventListener('click', () => {
	const itemIdSelected = parseInt(itemSelect.value);
	if (!itemIdSelected) return alert('Select an item');
	const item = currentItems.find((i) => i.id === itemIdSelected);
	if (!item) return;

	const tr = document.createElement('tr');
	tr.id = `row-${orderItemId}`;

	// Determine dimension label based on orientation
	const dimensionLabel = item.orientation === 'vertical' ? 'Height' : 'Length';

	let widthCell;
	if (item.is_modular) {
		widthCell = `<input type="number" class="widthInput" data-id="${orderItemId}" value="1" min="0.01" step="0.01">`;
	} else if (item.standard_width) {
		widthCell = `<select class="widthInput" data-id="${orderItemId}">${item.standard_width.map((w) => `<option value="${w}">${w}</option>`).join('')}</select>`;
		if (item.standard_width_flexible) {
			widthCell += `<input type="number" class="customWidthInput" data-id="${orderItemId}" placeholder="Custom" min="0.01" step="0.01">`;
		}
	} else {
		widthCell = `<input type="number" class="widthInput" data-id="${orderItemId}" value="1" min="0.01" step="0.01">`;
	}

	tr.innerHTML = `
    <td>${orderItemId + 1}</td>
    <td>${item.name}</td>
    <td>${widthCell}</td>
    <td>
			<input type="number" class="lengthInput" data-id="${orderItemId}" value="1" min="0.01" step="0.01" placeholder="${dimensionLabel}">
			<div style="font-size: 0.8em; color: #666;">${dimensionLabel}</div>
		</td>
    <td><input type="number" class="qtyInput" data-id="${orderItemId}" value="1" min="1" step="1"></td>
    <td>${item.customer_price_per_unit}</td>
    <td>${item.base_price || 0}</td>
    <td class="tilesCell" data-id="${orderItemId}">—</td>
    <td class="moduleDimensionsCell" data-id="${orderItemId}">—</td>
    <td>${item.measurement_type}</td>
    <td class="materialCell" data-id="${orderItemId}">₱0.00</td>
    <td class="installCell" data-id="${orderItemId}">₱0.00</td>
    <td class="totalCell" data-id="${orderItemId}">₱0.00</td>
    <td><button class="danger" onclick="removeRow(${orderItemId})">X</button></td>
  `;

	orderBody.appendChild(tr);
	attachLiveCompute(orderItemId, item);
	orderItemId++;
	itemSelect.value = '';
	categorySelect.value = '';
});

// Clear items
clearItemsBtn.addEventListener('click', () => {
	orderBody.innerHTML = '';
	allTotals = [];
	updateGrandTotal();
});

// Remove row
function removeRow(id) {
	document.getElementById(`row-${id}`).remove();
	allTotals[id] = 0;
	updateGrandTotal();
}

// Attach compute
function attachLiveCompute(id, item) {
	const widthEl = document.querySelector(`#row-${id} .widthInput`);
	const lengthEl = document.querySelector(`#row-${id} .lengthInput`);
	const qtyEl = document.querySelector(`#row-${id} .qtyInput`);
	const customWidthEl = document.querySelector(`#row-${id} .customWidthInput`);

	[widthEl, lengthEl, qtyEl, customWidthEl].forEach((el) => {
		if (el) el.addEventListener('input', () => computeRow(id, item));
	});

	computeRow(id, item);
}

// Compute row - FIXED VERSION
function computeRow(id, item) {
	let width = parseFloat(document.querySelector(`#row-${id} .widthInput`).value) || 0;
	const dimension = parseFloat(document.querySelector(`#row-${id} .lengthInput`).value) || 0;
	let qty = parseInt(document.querySelector(`#row-${id} .qtyInput`).value) || 1;
	if (qty < 1) qty = 1;

	// If custom width entered, override
	const customWidthEl = document.querySelector(`#row-${id} .customWidthInput`);
	if (customWidthEl && parseFloat(customWidthEl.value) > 0) width = parseFloat(customWidthEl.value);

	let materialCost = 0,
		installCost = 0,
		totalCost = 0,
		tilesNeeded = '—',
		moduleDimensions = '—';

	if (item.is_modular) {
		// FIXED: Proper modular computation with area allowance
		const moduleWidth = item.standard_width ? item.standard_width[0] : 1;
		const moduleDimension = item.standard_length
			? item.standard_length[0]
			: item.standard_height
				? item.standard_height[0]
				: 1;

		// Set module dimensions display
		moduleDimensions = `${moduleWidth} × ${moduleDimension}`;

		let roomArea = width * dimension;

		// Apply area allowance if present
		if (item.area_allowance) {
			roomArea *= 1 + item.area_allowance;
		}

		const moduleArea = moduleWidth * moduleDimension;
		const modulesNeeded = Math.ceil(roomArea / moduleArea);

		tilesNeeded = `${modulesNeeded} modules`;
		materialCost = modulesNeeded * item.customer_price_per_unit * qty;
		installCost = Math.max(roomArea, item.minimum_units) * item.install_rate * qty;
		totalCost = materialCost + installCost + (item.base_price || 0) * qty;
	} else {
		// Non-modular items
		const area = width * dimension;
		materialCost = area * item.customer_price_per_unit * qty;
		installCost = Math.max(area, item.minimum_units) * item.install_rate * qty;
		totalCost = materialCost + installCost + (item.base_price || 0) * qty;

		// For non-modular items, show module dimensions if available
		if (item.standard_width && (item.standard_length || item.standard_height)) {
			const moduleWidth = item.standard_width[0];
			const moduleDimension = item.standard_length
				? item.standard_length[0]
				: item.standard_height
					? item.standard_height[0]
					: '—';
			moduleDimensions = `${moduleWidth} × ${moduleDimension}`;
		}
	}

	document.querySelector(`#row-${id} .tilesCell`).textContent = tilesNeeded;
	document.querySelector(`#row-${id} .moduleDimensionsCell`).textContent = moduleDimensions;
	document.querySelector(`#row-${id} .materialCell`).textContent = `₱${materialCost.toFixed(2)}`;
	document.querySelector(`#row-${id} .installCell`).textContent = `₱${installCost.toFixed(2)}`;
	document.querySelector(`#row-${id} .totalCell`).textContent = `₱${totalCost.toFixed(2)}`;

	allTotals[id] = totalCost;
	updateGrandTotal();
}

// Update Grand Total
function updateGrandTotal() {
	const total = allTotals.reduce((acc, val) => acc + (val || 0), 0);
	grandTotalEl.textContent = `Grand Total: ₱${total.toFixed(2)}`;
}

// Modals
closeButtons.forEach((btn) =>
	btn.addEventListener('click', () => (btn.parentElement.parentElement.style.display = 'none'))
);

submitOrderBtn.addEventListener('click', () => {
	if (orderBody.children.length === 0) return alert('No items to submit');

	let html = `<table style="width:100%;border-collapse:collapse;"><tr>
  <th>#</th><th>Item</th><th>Width</th><th>Dimension</th><th>Qty</th><th>Price</th><th>Base Price</th><th>Tiles/Modules</th><th>Module Size</th><th>Unit</th><th>Material</th><th>Install</th><th>Total</th></tr>`;

	Array.from(orderBody.children).forEach((tr, i) => {
		const tds = tr.children;
		const itemName = tds[1].textContent.trim();
		const width = tds[2].querySelector('input,select')?.value || '—';
		const dimension = tds[3].querySelector('input')?.value || '—';
		const dimensionLabel = tds[3].querySelector('div')?.textContent || 'Dim';
		const qty = tds[4].querySelector('input')?.value || '—';
		const price = tds[5].textContent;
		const basePrice = tds[6].textContent;
		const tiles = tds[7].textContent;
		const moduleDimensions = tds[8].textContent;
		const measurementType = tds[9].textContent;
		const material = tds[10].textContent;
		const install = tds[11].textContent;
		const total = tds[12].textContent;

		html += `<tr>
      <td>${i + 1}</td><td>${itemName}</td><td>${width}</td><td>${dimension} (${dimensionLabel})</td><td>${qty}</td>
      <td>${price}</td><td>${basePrice}</td><td>${tiles}</td><td>${moduleDimensions}</td><td>${measurementType}</td>
      <td>${material}</td><td>${install}</td><td>${total}</td>
    </tr>`;
	});

	html += `</table>`;
	orderSummary.innerHTML = html;
	orderModal.style.display = 'block';
});

proceedCustomerBtn.addEventListener('click', () => {
	orderModal.style.display = 'none';
	customerModal.style.display = 'block';
});

confirmCustomerBtn.addEventListener('click', () => {
	const fname = document.getElementById('firstName').value;
	const lname = document.getElementById('lastName').value;
	const email = document.getElementById('email').value;
	const mobile = document.getElementById('mobile').value;
	if (!fname || !lname || !email || !mobile) return alert('Please fill all fields');
	customerModal.style.display = 'none';
	successModal.style.display = 'block';
});

function closeSuccessModal() {
	successModal.style.display = 'none';
}
