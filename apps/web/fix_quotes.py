with open('src/app/dashboard/orders/new/page.tsx', 'r') as f:
    content = f.read()
content = content.replace('\\"', '"')
with open('src/app/dashboard/orders/new/page.tsx', 'w') as f:
    f.write(content)
print('Done')
