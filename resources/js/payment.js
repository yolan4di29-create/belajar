export const paymentMethods = [
    { value: 'bri_transfer', label: 'Transfer bank BRI' },
    { value: 'seabank_transfer', label: 'Transfer SeaBank' },
    { value: 'dana', label: 'DANA' },
    { value: 'gopay', label: 'GoPay' },
];

export const paymentMethodLabels = {
    bank_transfer: 'Transfer bank BRI',
    bri_transfer: 'Transfer bank BRI',
    seabank_transfer: 'Transfer SeaBank',
    dana: 'DANA',
    gopay: 'GoPay',
    cash_on_delivery: 'Tunai saat barang diterima (COD)',
};

export const paymentAccounts = {
    bank_transfer: { name: 'BRI', number: '791501012523531', accountHolder: 'YOLAN ADI PRATAMA' },
    bri_transfer: { name: 'BRI', number: '791501012523531', accountHolder: 'YOLAN ADI PRATAMA' },
    seabank_transfer: { name: 'SeaBank', number: '901108258340', accountHolder: 'YOLAN ADI PRATAMA' },
    dana: { name: 'DANA', number: '082351112623', accountHolder: 'YOLAN ADI PRATAMA' },
    gopay: { name: 'GoPay', number: '082351112623', accountHolder: 'yolan' },
};