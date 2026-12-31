from sqlalchemy import inspect, text
from app.db.session import engine

with engine.begin() as connection:
    columns = {column['name'] for column in inspect(connection).get_columns('sales')}
    if 'created_by_user_id' not in columns:
        connection.execute(text(
            'ALTER TABLE sales ADD COLUMN created_by_user_id INTEGER '
            'REFERENCES users(id) ON DELETE SET NULL'
        ))
        print('Added sales.created_by_user_id')
    else:
        print('sales.created_by_user_id already exists')

    indexes = {index['name'] for index in inspect(connection).get_indexes('sales')}
    if 'ix_sales_created_by_user_id' not in indexes:
        connection.execute(text(
            'CREATE INDEX ix_sales_created_by_user_id ON sales (created_by_user_id)'
        ))
        print('Created index ix_sales_created_by_user_id')

print('Migration completed. Existing sales were preserved.')
