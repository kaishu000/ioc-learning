import pgPromise from 'pg-promise';
const pgp=pgPromise()
const db = pgp(`postgres://${process.env.POSTGRES_USER}:${process.env.POSTGRES_PASSWORD}@${process.env.DB_HOST}:${process.env.DB_PORT}/${process.env.POSTGRES_DB}`);


export const getTask=async()=>{
    let result=[];
    await db.any('SELECT * FROM tasks')
      .then((data) => {
        result=data;
      })
      .catch((error) => {
        console.log('ERROR:', error);
      });
    return result;
}

export const addTask=async(name)=>{
  await db.none("INSERT INTO tasks(name) VALUES($1)", [name])
}

export const deleteTask=async(id)=>{
  await db.none("DELETE FROM tasks WHERE id=$1", [id])
}